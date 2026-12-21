// Проставляет фото товарам в уже заполненной базе (без пересоздания таблиц — заказы и корзины не трогает).
// Запуск: npm run photos
import { getSql } from "../lib/db.js";
import { products } from "../data/catalog.js";
import { photoFor } from "../data/photos.js";

const sql = getSql();
const updates = products.map((p) => [p.name, photoFor(p.name)]).filter(([, file]) => file);
const missing = products.filter((p) => !photoFor(p.name)).map((p) => p.name);

const results = await sql.transaction(
  updates.map(([name, file]) => sql`UPDATE products SET image_url = ${file} WHERE name = ${name} RETURNING id`)
);
const updated = results.filter((rows) => rows.length).length;
console.log(`Фото проставлены: ${updated} из ${products.length} товаров.`);
if (missing.length) console.log("Без фото:", missing.join(", "));
if (updated < updates.length) console.log("Не найдены в базе:", updates.filter((_, i) => !results[i].length).map(([n]) => n).join(", "));
