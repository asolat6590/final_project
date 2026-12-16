-- Таблица RAG-индекса (pgvector). Применяется скриптом scripts/index.js (npm run index).
-- Команды идемпотентны: таблица создаётся, только если её ещё нет.

CREATE EXTENSION IF NOT EXISTS vector;

-- Один чанк = кусок знаний с вектором gemini-embedding-001 (768 измерений, нормализован).
-- id: "product:12" для товара или "delivery.md#2" для раздела документа.
-- content_hash — хэш текста и модели: если он не изменился, вектор не пересчитываем.
CREATE TABLE IF NOT EXISTS knowledge_chunks (
  id            TEXT PRIMARY KEY,
  source        TEXT NOT NULL CHECK (source IN ('product', 'document')),
  document      TEXT,
  product_id    INTEGER REFERENCES products(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  content       TEXT NOT NULL,
  content_hash  TEXT NOT NULL,
  model         TEXT NOT NULL,
  embedding     vector(768) NOT NULL,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Индекс для быстрого поиска по косинусной близости.
CREATE INDEX IF NOT EXISTS knowledge_chunks_embedding_idx
  ON knowledge_chunks USING hnsw (embedding vector_cosine_ops);
