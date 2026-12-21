// Создаёт таблицы и заполняет каталог.
// Запуск: npm run seed  (читает DATABASE_URL из .env.local)
// ВНИМАНИЕ: пересоздаёт ВСЕ таблицы — корзины и заказы тоже удаляются.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getSql } from "../lib/db.js";
import { categories, products, discounts } from "../data/catalog.js";
import { photoFor } from "../data/photos.js";

const SHELVES = 3;
const DAY = 24 * 60 * 60 * 1000;

const sql = getSql();

async function applySchema() {
  const schemaPath = fileURLToPath(new URL("../data/schema.sql", import.meta.url));
  const statements = readFileSync(schemaPath, "utf8")
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(/;\s*$/m)
    .map((s) => s.trim())
    .filter(Boolean);

  // Драйвер Neon по HTTP выполняет одну команду за запрос — отправляем их одной транзакцией.
  await sql.transaction(statements.map((s) => sql.query(s)));
  console.log(`Схема применена: ${statements.length} команд`);
}

// Раскладка по полкам: каждая категория занимает свой блок мест в ряду,
// товары идут по полкам 1→3, затем к следующему месту.
function placeProducts() {
  const nextSlotByAisle = {};
  const placed = [];

  for (const cat of categories) {
    const items = products.filter((p) => p.category === cat.slug);
    const firstSlot = nextSlotByAisle[cat.aisle] ?? 1;
    items.forEach((p, i) => {
      placed.push({ ...p, shelf: (i % SHELVES) + 1, slot: firstSlot + Math.floor(i / SHELVES) });
    });
    nextSlotByAisle[cat.aisle] = firstSlot + Math.ceil(items.length / SHELVES);
  }
  return placed;
}

async function seedCatalog() {
  const catRows = await sql.transaction(
    categories.map(
      (c) => sql`INSERT INTO categories (slug, name, aisle, color)
                 VALUES (${c.slug}, ${c.name}, ${c.aisle}, ${c.color}) RETURNING id, slug`
    )
  );
  const catId = Object.fromEntries(catRows.map(([row]) => [row.slug, row.id]));

  const placed = placeProducts();
  const productRows = await sql.transaction(
    placed.map((p) => {
      const categoryId = catId[p.category];
      if (!categoryId) throw new Error(`Неизвестная категория у товара "${p.name}": ${p.category}`);
      return sql`INSERT INTO products
        (name, brand, category_id, price_uzs, unit, stock, description, composition, tags, image_url, shelf, slot)
        VALUES (${p.name}, ${p.brand}, ${categoryId}, ${p.price}, ${p.unit}, ${p.stock},
                ${p.description}, ${p.composition}, ${p.tags}, ${photoFor(p.name) ?? `/placeholders/${p.category}.svg`},
                ${p.shelf}, ${p.slot})
        RETURNING id, name`;
    })
  );
  const productId = Object.fromEntries(productRows.map(([row]) => [row.name, row.id]));

  const now = Date.now();
  const startsAt = new Date(now - 2 * DAY).toISOString();
  const endsAt = new Date(now + 14 * DAY).toISOString();
  await sql.transaction(
    discounts.map((d) => {
      const id = productId[d.product];
      if (!id) throw new Error(`Скидка на неизвестный товар: "${d.product}"`);
      return sql`INSERT INTO discounts (product_id, percent, starts_at, ends_at, title)
                 VALUES (${id}, ${d.percent}, ${startsAt}, ${endsAt}, ${d.title})`;
    })
  );

  console.log(
    `Добавлено: категорий ${categories.length}, товаров ${placed.length}, скидок ${discounts.length}`
  );
}

try {
  await applySchema();
  await seedCatalog();
  console.log("Готово. RAG-индекс удалён — постройте его заново: npm run index");
} catch (error) {
  console.error("Ошибка seed:", error.message);
  process.exit(1);
}
