// Картинки товаров, загруженные через админку. Хранятся в Neon (таблица product_images):
// на Vercel нельзя писать файлы на диск, а отдельное хранилище потребовало бы ещё ключей.
// Каждая картинка при загрузке приводится к квадрату 600×600 WebP (~30–60 КБ) и отдаётся по /api/images/:id.
// Импорты относительные — файл работает и в Next.js, и в обычном Node.

import sharp from "sharp";
import { sql } from "../db.js";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel принимает тело запроса до 4,5 МБ
const SIZE = 600;
const BACKGROUND = "#ffffff";

// Разрешённые адреса картинок товара: загруженные, фото из public/products и заглушки категорий.
// Внешние ссылки не принимаем — картинка должна грузиться с нашего сайта (и в 3D-зале как текстура).
const IMAGE_URL = /^\/(api\/images\/\d+|products\/[a-z0-9-]+\.webp|placeholders\/[a-z-]+\.svg)$/;
export const isAllowedImageUrl = (url) => typeof url === "string" && IMAGE_URL.test(url);

let ready = null;
function ensureTable() {
  ready ??= sql`
    CREATE TABLE IF NOT EXISTS product_images (
      id          SERIAL PRIMARY KEY,
      data        BYTEA NOT NULL,
      mime        TEXT NOT NULL,
      bytes       INTEGER NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

export class ImageError extends Error {}

/**
 * Сохранить картинку: проверка, что это изображение, квадрат 600×600, WebP.
 * @param {Buffer} input исходный файл (JPEG, PNG, WebP, AVIF, GIF)
 * @param {{ fit?: "cover" | "contain" }} options cover — обрезать по центру интереса, contain — вписать целиком на белом фоне
 * @returns {Promise<{ id: number, url: string, bytes: number }>}
 */
export async function saveProductImage(input, { fit = "cover" } = {}) {
  if (!input?.length) throw new ImageError("Файл пустой");
  if (input.length > MAX_UPLOAD_BYTES) throw new ImageError("Файл больше 4 МБ");

  let output;
  try {
    const image = sharp(input, { limitInputPixels: 40_000_000 });
    const meta = await image.metadata();
    if (!["jpeg", "png", "webp", "avif", "gif", "heif"].includes(meta.format)) throw new ImageError("Нужна картинка JPG, PNG или WebP");
    if ((meta.width ?? 0) < 120 || (meta.height ?? 0) < 120) throw new ImageError("Картинка слишком маленькая: нужно хотя бы 120×120");
    output = await image
      .rotate()
      .resize(SIZE, SIZE, fit === "contain" ? { fit: "contain", background: BACKGROUND } : { fit: "cover", position: "attention" })
      .flatten({ background: BACKGROUND })
      .webp({ quality: 80 })
      .toBuffer();
  } catch (error) {
    if (error instanceof ImageError) throw error;
    throw new ImageError("Не удалось прочитать картинку — возможно, файл повреждён");
  }

  await ensureTable();
  const [row] = await sql`
    INSERT INTO product_images (data, mime, bytes)
    VALUES (decode(${output.toString("base64")}, 'base64'), 'image/webp', ${output.length})
    RETURNING id
  `;
  return { id: row.id, url: `/api/images/${row.id}`, bytes: output.length };
}

/** Картинка по id → { data: Buffer, mime } или null. */
export async function getProductImage(id) {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return null;
  await ensureTable();
  const [row] = await sql`SELECT encode(data, 'base64') AS data, mime FROM product_images WHERE id = ${n}`;
  return row ? { data: Buffer.from(row.data, "base64"), mime: row.mime } : null;
}

/** Удалить загруженную картинку, если на неё больше не ссылается ни один товар. */
export async function deleteImageIfUnused(url) {
  const id = url?.match(/^\/api\/images\/(\d+)$/)?.[1];
  if (!id) return;
  await ensureTable();
  await sql`
    DELETE FROM product_images
    WHERE id = ${Number(id)} AND NOT EXISTS (SELECT 1 FROM products WHERE image_url = ${url})
  `;
}
