// RAG-движок на эмбеддингах Google (gemini-embedding-001) и косинусной близости.
// Перенесён из googleRagEngine.js (проект english tutor) и адаптирован:
//  - ES-модули, без внешних зависимостей (только fetch);
//  - ключ API передаётся заголовком x-goog-api-key, а не в URL (не попадает в логи);
//  - размерность 768 (outputDimensionality) + нормализация — чтобы хранить векторы в pgvector;
//  - повтор запроса при 429/5xx.
// Хранение векторов и поиск по базе — в lib/tools/knowledge.js (pgvector), здесь только математика и API.

export const DEFAULT_EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";
export const EMBEDDING_DIMENSIONS = 768;

const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const BATCH_SIZE = 20;

// Кэш эмбеддингов запросов в памяти процесса (одинаковые вопросы не пересчитываем).
const vectorCache = new Map();
const CACHE_LIMIT = 500;

/**
 * Косинусная близость: cos(θ) = (A · B) / (||A|| * ||B||)
 */
export function cosineSimilarity(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Google нормализует только векторы полной размерности (3072); укороченные нормализуем сами.
export function normalize(vec) {
  const norm = Math.sqrt(vec.reduce((s, x) => s + x * x, 0));
  return norm === 0 ? vec : vec.map((x) => x / norm);
}

function apiKeyOrThrow(apiKey) {
  if (!apiKey) throw new Error("GEMINI_API_KEY не задан (добавьте его в .env.local)");
  return apiKey;
}

async function callGemini(path, body, apiKey) {
  const url = `${API_BASE}/${path}`;
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKeyOrThrow(apiKey) },
      body: JSON.stringify(body),
    });
    if (response.ok) return response.json();

    const retryable = response.status === 429 || response.status >= 500;
    if (retryable && attempt < 4) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      continue;
    }
    const errorText = await response.text();
    throw new Error(`Google AI Studio Embedding Error (${response.status}): ${errorText.slice(0, 500)}`);
  }
}

function embedRequest(text, taskType, embeddingModel) {
  return {
    model: `models/${embeddingModel}`,
    content: { parts: [{ text }] },
    taskType,
    outputDimensionality: EMBEDDING_DIMENSIONS,
  };
}

/**
 * Эмбеддинг одного текста.
 * @param {string} text
 * @param {'RETRIEVAL_QUERY' | 'RETRIEVAL_DOCUMENT' | 'SEMANTIC_SIMILARITY'} taskType
 * @returns {Promise<number[]>} нормализованный вектор длины EMBEDDING_DIMENSIONS
 */
export async function getEmbedding(
  text,
  taskType = "RETRIEVAL_DOCUMENT",
  apiKey = process.env.GEMINI_API_KEY || "",
  embeddingModel = DEFAULT_EMBEDDING_MODEL
) {
  const cacheKey = `${embeddingModel}:${taskType}:${text}`;
  if (vectorCache.has(cacheKey)) return vectorCache.get(cacheKey);

  const data = await callGemini(
    `${encodeURIComponent(embeddingModel)}:embedContent`,
    embedRequest(text, taskType, embeddingModel),
    apiKey
  );
  const vector = data?.embedding?.values;
  if (!Array.isArray(vector)) {
    throw new Error("Invalid embedding vector structure received from Google AI Studio.");
  }

  const normalized = normalize(vector);
  if (vectorCache.size >= CACHE_LIMIT) vectorCache.delete(vectorCache.keys().next().value);
  vectorCache.set(cacheKey, normalized);
  return normalized;
}

/**
 * Посчитать векторы для чанков, у которых их ещё нет (пачками по 20 через batchEmbedContents,
 * при ошибке пачки — по одному). Записывает chunk.vector и возвращает тот же массив.
 * @param {Array<{id: string, text: string, vector?: number[]}>} chunks
 */
export async function indexKnowledgeChunks(
  chunks,
  apiKey = process.env.GEMINI_API_KEY || "",
  embeddingModel = DEFAULT_EMBEDDING_MODEL,
  onProgress = () => {}
) {
  const missing = chunks.filter((c) => !c.vector);

  for (let i = 0; i < missing.length; i += BATCH_SIZE) {
    const batch = missing.slice(i, i + BATCH_SIZE);
    try {
      const data = await callGemini(
        `${encodeURIComponent(embeddingModel)}:batchEmbedContents`,
        { requests: batch.map((c) => embedRequest(c.text, "RETRIEVAL_DOCUMENT", embeddingModel)) },
        apiKey
      );
      const embeddings = data?.embeddings || [];
      batch.forEach((chunk, idx) => {
        const vec = embeddings[idx]?.values;
        if (Array.isArray(vec)) chunk.vector = normalize(vec);
      });
    } catch (err) {
      console.warn("[RAG] batchEmbedContents не сработал, считаю по одному:", err.message);
    }

    // Добиваем то, что не посчиталось пачкой.
    for (const chunk of batch.filter((c) => !c.vector)) {
      try {
        chunk.vector = await getEmbedding(chunk.text, "RETRIEVAL_DOCUMENT", apiKey, embeddingModel);
      } catch (err) {
        console.warn(`[RAG] Не удалось посчитать вектор для ${chunk.id}:`, err.message);
      }
    }
    onProgress(Math.min(i + BATCH_SIZE, missing.length), missing.length);
  }

  return chunks;
}

/**
 * Поиск top-K чанков в памяти по косинусной близости (без базы — для тестов и небольших наборов).
 * В магазине поиск идёт в Neon через pgvector: lib/tools/knowledge.js.
 */
export async function retrieveRelevantChunks(
  userQuery,
  chunks,
  topK = 4,
  apiKey = process.env.GEMINI_API_KEY || "",
  embeddingModel = DEFAULT_EMBEDDING_MODEL
) {
  const queryVector = await getEmbedding(userQuery, "RETRIEVAL_QUERY", apiKey, embeddingModel);

  return chunks
    .filter((c) => Array.isArray(c.vector))
    .map((chunk) => {
      const similarity = cosineSimilarity(queryVector, chunk.vector);
      return { ...chunk, similarity, similarityPercent: Math.round(similarity * 100) };
    })
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK);
}

// Вектор → литерал pgvector: "[0.1,0.2,...]"
export function toPgVector(vec) {
  return `[${vec.join(",")}]`;
}
