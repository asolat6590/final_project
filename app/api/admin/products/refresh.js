import { rebuildIndex } from "@/lib/tools/knowledge";

// Помощник ищет товары и по смыслу (RAG). После правки названия, описания или состава
// пересчитываем вектор только изменённого товара. Без ключа Gemini просто пропускаем.
export async function refreshKnowledge() {
  if (!process.env.GEMINI_API_KEY) return;
  try {
    const result = await rebuildIndex();
    if (result.failed.length) console.error("[admin] не удалось обновить индекс для:", result.failed.join(", "));
  } catch (error) {
    console.error("[admin] индекс помощника не обновлён:", error.message);
  }
}
