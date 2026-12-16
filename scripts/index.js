// Перестраивает RAG-индекс в Neon (таблица knowledge_chunks, pgvector).
// Запуск: npm run index            — пересчитать только новые и изменённые чанки
//         npm run index -- --force — пересчитать все векторы заново
// Нужны DATABASE_URL и GEMINI_API_KEY в .env.local.

import { rebuildIndex } from "../lib/tools/knowledge.js";

const force = process.argv.includes("--force");

try {
  console.log(`Строю RAG-индекс${force ? " (все векторы заново)" : ""}…`);
  const started = Date.now();
  const stats = await rebuildIndex({
    force,
    onProgress: (done, total) => console.log(`  векторы: ${done}/${total}`),
  });
  console.log(
    `Готово за ${((Date.now() - started) / 1000).toFixed(1)} с: чанков ${stats.total} ` +
      `(товаров ${stats.products}, разделов документов ${stats.documents}); ` +
      `посчитано ${stats.embedded}, без изменений ${stats.unchanged}, удалено ${stats.removed}.`
  );
  if (stats.failed.length) {
    console.error(`Не удалось посчитать векторы для: ${stats.failed.join(", ")} — запустите ещё раз.`);
    process.exit(1);
  }
} catch (error) {
  console.error("Ошибка индексации:", error.message);
  process.exit(1);
}
