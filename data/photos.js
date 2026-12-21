// Фото товаров: файлы в public/products/, авторы и лицензии — в data/photo-credits.json
// (Wikimedia Commons, Flickr, Open Food Facts — только свободные лицензии CC BY / CC BY-SA / CC0 / общественное достояние).
// Товар находим по началу названия из data/catalog.js.

import { readFileSync } from "node:fs";

export const photoCredits = JSON.parse(readFileSync(new URL("./photo-credits.json", import.meta.url), "utf8"));

/** Путь к фото товара или null, если фото нет. */
export function photoFor(name) {
  return photoCredits.find((c) => name.startsWith(c.product))?.file ?? null;
}
