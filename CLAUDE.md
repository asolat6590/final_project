@AGENTS.md

# Bazaar3D — правила проекта

Выпускной проект: онлайн-супермаркет, где покупатель ходит по 3D-залу, кладёт продукты
в корзину и оплачивает на кассе. В магазине работают ИИ-агенты (Gemini), есть MCP-сервер,
дашборд владельца и оплата через Stripe (тестовый режим).
Рынок — Узбекистан, цены в сумах (UZS), интерфейс на русском.

Стек: Next.js (App Router, JavaScript), Tailwind CSS, Neon Postgres (`@neondatabase/serverless`),
Gemini (REST API), Stripe (REST API, тестовый режим).

## Структура

- `app/` — страницы и API-роуты (`app/api/...`)
- `lib/` — общая логика; `lib/db.js` — подключение к Neon (`sql\`...\``, `pingDb()`)
- `lib/tools/` — инструменты: бизнес-логика, общая для API, агентов и MCP
  (`catalog.js` — товары и скидки, `cart.js` — корзина с проверкой остатков,
  `pricing.js` — цена со скидкой и формат сумм; без БД, можно в клиентских компонентах).
  Внутри `lib/` импорты относительные (`../db.js`), без `@/`, чтобы код работал и в обычном Node.
- `lib/rag.js` — эмбеддинги Gemini (`gemini-embedding-001`, 768 измерений) и косинусная близость;
  `lib/tools/knowledge.js` — RAG: `rebuildIndex()`, `searchKnowledge(query, topK)`; векторы в Neon (pgvector,
  `knowledge_chunks`). В чанки товаров цены не кладём — они подставляются из базы при поиске.
- `lib/tools/views.js` — компактные ответы для ИИ (товар, корзина, скидки, знания): общие для MCP и агентов
- `lib/agents/gemini.js` — общий цикл агентов (`runAgent`: вызов Gemini, повторы, запасная модель, function calling, `AgentError`);
  агент = { systemPrompt, tools, handlers, isUserError }. Новый агент — только через него, без копии цикла.
- `lib/agents/analyst.js` — ИИ-аналитик владельца (до 8 шагов): продажи и сравнение периодов, топ, отделы, прогноз остатков
  (`getStockForecast`), заказы, скидки; меняет магазин (`create_discount`, `disable_discount`, `set_stock`) только с `confirmed: true`
  после явного «да». Маршрут `app/api/agent/analyst` (только после входа в админку), чат — `components/admin/AnalystChat.js`, страница `/admin/assistant`
- `lib/agents/shopper.js` — помощник покупателя (Gemini function calling, до 6 шагов с инструментами);
  маршрут `app/api/agent/shopper`, чат — `components/ShopperChat.js`. Корзину агент берёт только из cookie
  покупателя; товары из `locate_product`/`add_to_cart` чат передаёт в `guideTo()` (подсветка и дорожка в 3D-зале); удаление — только с `confirmed: true` после явного «да»
- `lib/tools/orders.js` — заказы и оплата: `createOrder` (пересчёт по базе, проверка остатков, заказ pending +
  Stripe Checkout Session), `getOrder`, `markOrderPaid` (идемпотентно: paid + списание + очистка корзины одним SQL).
  `lib/stripe.js` — Stripe REST через `fetch` (без SDK), валюта UZS в тийинах (×100), проверка подписи вебхука.
  Маршруты: `app/api/checkout`, `app/api/stripe/webhook`; страницы `/checkout/success`, `/checkout/cancel`
- `lib/tools/stats.js` — статистика продаж (только paid, дни по Asia/Tashkent): сводка, по дням, топ, категории, дефицит.
  `lib/tools/admin.js` — создание и правка товаров (`createProduct`, `updateProduct`, авторасстановка по полкам `findPlace`), скидки, список заказов.
  `lib/tools/images.js` — фото из админки: `sharp` → WebP 600×600 в Neon (`product_images`), `/api/images/:id`; в `image_url` товара допустимы только свои адреса (`isAllowedImageUrl`). `lib/admin-auth.js` — вход в админку (cookie `bz_admin`).
  Страницы `app/admin/` (вход + группа `(panel)`, каждая страница вызывает `requireAdminPage()` внутри Suspense),
  API `app/api/admin/*` — всё через `adminRoute()` из `app/api/admin/guard.js`. Графики — recharts в `components/admin/Charts.js`
- Магазин — группа `app/(shop)/` со своим layout (шапка, корзина, чат); корневой layout — только шрифты
- `components/store/` — 3D-зал `/store`: `layout.js` (геометрия зала, расстановка товаров, столкновения, A*),
  `shapes.js` (вид товара: `lookFor` — вырезанная с белого фона упаковка «card» в реальный размер, мясо в лотках «tray»,
  фрукты/овощи горкой; регулярки по названию — с началом слова, иначе «йогурт» ловит «огур»), `cutout.js` (вырезание фона фото),
  `textures.js` (canvas-текстуры, `loadProductImages`), `Hall.js`, `Products.js`, `Player.js`
  (управление без захвата курсора: тянуть мышью — смотреть, влево = налево; палец — «тащит картинку»), `StoreExperience.js` (Canvas + связь с корзиной/помощником/кассой), `StoreHud.js` (корзина внизу, стрелки, ценник, состав, окно кассы), `StoreLoader.js` (`next/dynamic`, `ssr: false`).
  Однотипные объекты — только через `useInstancedMesh` (`instancing.js`): матрицы заполняются при создании меша
- `scripts/seed-orders.js` — `npm run seed:orders`: 120 демо-заказов за 30 дней (сессии `seed-orders-*`)
- `lib/session.js` — id покупателя в cookie `bz_session` (только для Next.js)
- Корзина на клиенте: `components/CartProvider.js` (`useCart()`), API — `app/api/cart/*`
- `mcp/server.js` — MCP-сервер (stdio, `npm run mcp`), запускается обычным Node без Next.js:
  только относительные импорты, env через dotenv из `.env.local` (`mcp/env.js` импортируется первым), в stdout ничего не печатать
  (там протокол) — логи только через `console.error`
- `app/cart/[sessionId]` — корзина по ссылке (например, собранная через MCP) с кнопкой оплаты
- `components/` — React-компоненты (в т.ч. 3D-зал)
- `data/` — `schema.sql` (схема БД), `catalog.js` (стартовые категории, товары, скидки),
  `knowledge_schema.sql` (таблица RAG) и `knowledge/*.md` (доставка, возврат, магазин, рецепты)
- `data/photos.js` + `data/photo-credits.json` — фото товаров (`public/products/*.webp`) с авторами и лицензиями;
  новое фото — только со свободной лицензией и с записью в `photo-credits.json`. `npm run photos` — обновить фото в базе
- `scripts/index.js` — `npm run index`: перестраивает RAG-индекс (`-- --force` — все векторы заново)
- `scripts/seed.js` — `npm run seed`: пересоздаёт все таблицы и заливает каталог
  (удаляет корзины и заказы!)

## Правила

1. **Вся бизнес-логика живёт в `lib/tools/`** — поиск товаров, корзина, заказы, статистика —
   как обычные async-функции. API-роуты, ИИ-агенты и MCP-сервер только вызывают их и не
   дублируют логику и SQL.
2. **Цены и остатки берутся только из базы.** Модель никогда не выдумывает цену, остаток или
   товар: если данных нет в БД — так и говорим. Итог заказа считается на сервере из цен в БД.
3. **Gemini:** REST API `generativelanguage.googleapis.com` через `fetch` (как в `lib/rag.js` и
   `lib/agents/shopper.js`), ключ — заголовком `x-goog-api-key`, не в URL. Имя модели — из
   `process.env.GEMINI_MODEL`, по умолчанию `gemini-3.5-flash-lite`; запасная — `gemini-3.1-flash-lite`
   (только до первого вызова инструмента). У каждого вызова — таймаут.
4. **Деньги:** цены в сумах, целые числа (без копеек), формат вывода `12 500 сум`.
   Интерфейс и ответы агентов — на русском.
5. **Секреты** только в `.env.local` (не коммитится); новые переменные добавлять в `.env.example`.
   Stripe — только тестовые ключи.
6. **После каждой задачи** кратко написать: какие файлы изменены и как проверить.
