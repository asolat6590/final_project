// База знаний магазина (RAG): товары (описание и состав) + документы data/knowledge/*.md.
// Векторы хранятся в Neon (pgvector, таблица knowledge_chunks), поиск — по косинусной близости.
// rebuildIndex() вызывается из scripts/index.js, searchKnowledge() — из API, агентов и MCP.

import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sql, getSql } from "../db.js";
import {
  DEFAULT_EMBEDDING_MODEL,
  EMBEDDING_DIMENSIONS,
  getEmbedding,
  indexKnowledgeChunks,
  toPgVector,
} from "../rag.js";
import { getProductsByIds } from "./catalog.js";


// Пути к data/ считаются от этого файла. Нужны только rebuildIndex (скрипт npm run index, обычный Node);
// в Next.js файл бандлится, поэтому пути вычисляются лениво, а не при импорте.
function dataPath(...parts) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.join(here, "..", "..", "data", ...parts);
}
const MAX_TOP_K = 10;

// ── Сборка чанков ─────────────────────────────────────────────────

// Один чанк на товар: описание, состав, категория, теги. Цен и остатков здесь нет —
// они меняются и берутся из базы в момент ответа.
async function productChunks() {
  const rows = await sql`
    SELECT p.id, p.name, p.brand, p.unit, p.description, p.composition, p.tags,
           c.name AS category, c.aisle
    FROM products p JOIN categories c ON c.id = p.category_id
    ORDER BY p.id
  `;
  return rows.map((p) => ({
    id: `product:${p.id}`,
    source: "product",
    document: null,
    productId: p.id,
    title: p.name,
    text: [
      `Товар: ${p.name}. Бренд: ${p.brand}. Категория: ${p.category} (ряд ${p.aisle}). Продаётся: ${p.unit}.`,
      `Описание: ${p.description}`,
      `Состав: ${p.composition}`,
      p.tags.length ? `Особенности: ${p.tags.join(", ")}.` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  }));
}

// Markdown режется по разделам «## ». Заголовок документа (# ...) добавляется к каждому чанку.
export function splitMarkdown(fileName, markdown) {
  const docTitle = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? fileName;
  const sections = markdown.split(/^##\s+/m).slice(1);
  return sections
    .map((section, i) => {
      const [heading, ...body] = section.split("\n");
      const content = body.join("\n").trim();
      return {
        id: `${fileName}#${i + 1}`,
        source: "document",
        document: fileName,
        productId: null,
        title: `${docTitle} — ${heading.trim()}`,
        text: `${docTitle}. ${heading.trim()}\n${content}`,
      };
    })
    .filter((c) => c.text.length > 0);
}

function documentChunks() {
  const dir = dataPath("knowledge");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .flatMap((f) => splitMarkdown(f, readFileSync(path.join(dir, f), "utf8")));
}

function hashChunk(chunk, model) {
  return createHash("sha256")
    .update(`${model}|${EMBEDDING_DIMENSIONS}|${chunk.title}|${chunk.text}`)
    .digest("hex");
}

async function applySchema() {
  const statements = readFileSync(dataPath("knowledge_schema.sql"), "utf8")
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(/;\s*$/m)
    .map((s) => s.trim())
    .filter(Boolean);
  const db = getSql();
  for (const statement of statements) await db.query(statement);
}

// ── Перестройка индекса ───────────────────────────────────────────

/**
 * Перестроить RAG-индекс. Векторы пересчитываются только для новых и изменённых чанков
 * (или для всех, если force = true). Удалённые товары и разделы убираются из индекса.
 */
export async function rebuildIndex({ force = false, onProgress } = {}) {
  const model = DEFAULT_EMBEDDING_MODEL;
  await applySchema();

  const chunks = [...(await productChunks()), ...documentChunks()];
  for (const c of chunks) c.hash = hashChunk(c, model);

  const existing = await sql`SELECT id, content_hash FROM knowledge_chunks`;
  const known = new Map(existing.map((r) => [r.id, r.content_hash]));
  const toEmbed = chunks.filter((c) => force || known.get(c.id) !== c.hash);

  await indexKnowledgeChunks(toEmbed, undefined, model, onProgress);
  const failed = toEmbed.filter((c) => !c.vector);
  const ready = toEmbed.filter((c) => c.vector);

  const db = getSql();
  for (let i = 0; i < ready.length; i += 25) {
    await db.transaction(
      ready.slice(i, i + 25).map(
        (c) => db`
          INSERT INTO knowledge_chunks (id, source, document, product_id, title, content, content_hash, model, embedding, updated_at)
          VALUES (${c.id}, ${c.source}, ${c.document}, ${c.productId}, ${c.title}, ${c.text}, ${c.hash}, ${model},
                  ${toPgVector(c.vector)}::vector, now())
          ON CONFLICT (id) DO UPDATE SET
            source = EXCLUDED.source, document = EXCLUDED.document, product_id = EXCLUDED.product_id,
            title = EXCLUDED.title, content = EXCLUDED.content, content_hash = EXCLUDED.content_hash,
            model = EXCLUDED.model, embedding = EXCLUDED.embedding, updated_at = now()
        `
      )
    );
  }

  const ids = chunks.map((c) => c.id);
  const removed = await sql`DELETE FROM knowledge_chunks WHERE NOT (id = ANY (${ids}::text[])) RETURNING id`;

  return {
    total: chunks.length,
    products: chunks.filter((c) => c.source === "product").length,
    documents: chunks.filter((c) => c.source === "document").length,
    embedded: ready.length,
    unchanged: chunks.length - toEmbed.length,
    removed: removed.length,
    failed: failed.map((c) => c.id),
  };
}

// ── Поиск ─────────────────────────────────────────────────────────

/**
 * Найти topK самых близких по смыслу кусков знаний: товары, доставка, возврат, магазин, рецепты.
 * Для товаров добавляется актуальная цена и остаток из базы (в самих чанках цен нет).
 * @param {string} query вопрос покупателя, например «как вернуть испорченное молоко»
 * @param {number} [topK=4] сколько результатов вернуть (1–10)
 */
export async function searchKnowledge(query, topK = 4) {
  const text = String(query ?? "").trim();
  if (!text) throw new Error("Пустой запрос");
  const k = Math.min(Math.max(Math.trunc(Number(topK)) || 4, 1), MAX_TOP_K);

  const vector = toPgVector(await getEmbedding(text, "RETRIEVAL_QUERY"));
  let rows;
  try {
    rows = await sql`
      SELECT id, source, document, product_id, title, content,
             1 - (embedding <=> ${vector}::vector) AS similarity
      FROM knowledge_chunks
      ORDER BY embedding <=> ${vector}::vector
      LIMIT ${k}
    `;
  } catch (error) {
    if (error.code === "42P01") throw new Error("RAG-индекс не создан: запустите npm run index");
    throw error;
  }
  if (rows.length === 0) throw new Error("RAG-индекс пуст: запустите npm run index");

  const products = await getProductsByIds(rows.filter((r) => r.product_id).map((r) => r.product_id));
  const byId = new Map(products.map((p) => [p.id, p]));

  return rows.map((r) => {
    const p = r.product_id ? byId.get(r.product_id) : null;
    return {
      id: r.id,
      source: r.source,
      document: r.document,
      title: r.title,
      content: r.content,
      similarity: Math.round(Number(r.similarity) * 1000) / 1000,
      product: p
        ? {
            id: p.id,
            name: p.name,
            unit: p.unit,
            priceUzs: p.priceUzs,
            finalPriceUzs: p.finalPriceUzs,
            discountPercent: p.discount?.percent ?? 0,
            stock: p.stock,
            inStock: p.inStock,
          }
        : null,
    };
  });
}
