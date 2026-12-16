-- Схема базы Bazaar3D (Neon Postgres).
-- Применяется скриптом scripts/seed.js. Каждая команда отделена ";" в конце строки.
-- Все деньги — целые суммы в сумах (UZS).

-- knowledge_chunks (RAG) тоже удаляется: id товаров меняются, индекс нужно построить заново (npm run index).
DROP TABLE IF EXISTS knowledge_chunks, order_items, orders, cart_items, carts, discounts, products, categories CASCADE;

-- Категории. aisle — номер ряда в 3D-зале (1-4), в одном ряду может быть несколько категорий.
CREATE TABLE categories (
  id     SERIAL PRIMARY KEY,
  slug   TEXT NOT NULL UNIQUE,
  name   TEXT NOT NULL UNIQUE,
  aisle  INTEGER NOT NULL CHECK (aisle BETWEEN 1 AND 4),
  color  TEXT NOT NULL
);

-- Товары. shelf/slot — где товар стоит в ряду: полка 1-3 (снизу вверх) и место на полке.
CREATE TABLE products (
  id           SERIAL PRIMARY KEY,
  name         TEXT NOT NULL,
  brand        TEXT NOT NULL,
  category_id  INTEGER NOT NULL REFERENCES categories(id),
  price_uzs    INTEGER NOT NULL CHECK (price_uzs > 0),
  unit         TEXT NOT NULL CHECK (unit IN ('шт', 'кг', 'л')),
  stock        INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  description  TEXT NOT NULL DEFAULT '',
  composition  TEXT NOT NULL DEFAULT '',
  tags         TEXT[] NOT NULL DEFAULT '{}',
  image_url    TEXT,
  shelf        INTEGER NOT NULL CHECK (shelf BETWEEN 1 AND 3),
  slot         INTEGER NOT NULL CHECK (slot >= 1),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX products_category_idx ON products (category_id);
CREATE INDEX products_tags_idx ON products USING GIN (tags);

-- Скидки. Цена со скидкой НЕ хранится — считается в коде (lib/tools/pricing.js).
CREATE TABLE discounts (
  id          SERIAL PRIMARY KEY,
  product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  percent     INTEGER NOT NULL CHECK (percent BETWEEN 1 AND 90),
  starts_at   TIMESTAMPTZ NOT NULL,
  ends_at     TIMESTAMPTZ NOT NULL,
  title       TEXT NOT NULL DEFAULT '',
  CHECK (ends_at > starts_at)
);
CREATE INDEX discounts_product_idx ON discounts (product_id);

-- Корзина покупателя, привязана к session_id из cookie.
CREATE TABLE carts (
  id          SERIAL PRIMARY KEY,
  session_id  TEXT NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Позиции корзины. quantity дробное, чтобы можно было взять 0.5 кг.
CREATE TABLE cart_items (
  cart_id     INTEGER NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity    NUMERIC(10, 3) NOT NULL CHECK (quantity > 0),
  added_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (cart_id, product_id)
);

-- Заказы.
CREATE TABLE orders (
  id                 SERIAL PRIMARY KEY,
  session_id         TEXT,
  status             TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled')),
  total_uzs          BIGINT NOT NULL CHECK (total_uzs >= 0),
  stripe_session_id  TEXT UNIQUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at            TIMESTAMPTZ
);
CREATE INDEX orders_status_idx ON orders (status, created_at);

-- Позиции заказа: название и цены копируются на момент покупки,
-- чтобы история не менялась при изменении каталога.
CREATE TABLE order_items (
  id              SERIAL PRIMARY KEY,
  order_id        INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id      INTEGER REFERENCES products(id) ON DELETE SET NULL,
  product_name    TEXT NOT NULL,
  price_uzs       INTEGER NOT NULL,          -- цена за единицу до скидки
  discount_percent INTEGER NOT NULL DEFAULT 0,
  unit_price_uzs  INTEGER NOT NULL,          -- цена за единицу с учётом скидки
  quantity        NUMERIC(10, 3) NOT NULL CHECK (quantity > 0),
  line_total_uzs  BIGINT NOT NULL
);
CREATE INDEX order_items_order_idx ON order_items (order_id);
