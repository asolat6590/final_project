# Bazaar3D

Онлайн-супермаркет с 3D-залом, ИИ-агентами, MCP-сервером и оплатой через Stripe (тестовый режим).
Цены в сумах (UZS), интерфейс на русском. Правила проекта — в [CLAUDE.md](CLAUDE.md).

## Запуск

1. `npm install`
2. Скопируйте `.env.example` в `.env.local` и заполните значения (минимум `DATABASE_URL`).
3. `npm run seed` — создать таблицы и заполнить каталог (пересоздаёт базу).
4. `npm run index` — построить RAG-индекс (нужен `GEMINI_API_KEY`).
5. `npm run dev` и откройте http://localhost:3000
6. Проверка подключения к базе: http://localhost:3000/api/health

## RAG (база знаний)

Индекс хранится в Neon: расширение pgvector, таблица `knowledge_chunks`, векторы `gemini-embedding-001` размерностью 768.
Что в него входит:
- по одному чанку на товар: описание, состав, категория и теги. Цен и остатков в чанках нет: при поиске они подставляются из базы;
- разделы файлов `data/knowledge/*.md`: доставка, возврат, о магазине, рецепты. Каждый раздел `## …` — отдельный чанк.

```bash
npm run index            # посчитать векторы только для новых и изменённых чанков
npm run index -- --force # пересчитать все векторы
```

Индекс нужно перестраивать после правки `data/knowledge/*.md`, изменения описаний товаров и после `npm run seed`
(seed удаляет индекс). Поиск: `searchKnowledge(query, topK = 4)` из `lib/tools/knowledge.js`.
Движок эмбеддингов и косинусная близость — в `lib/rag.js`.

## ИИ-помощник покупателя

Кнопка «Помощник» есть на всех страницах. Помощник отвечает по-русски и по-узбекски, ищет товары,
подсказывает, где они лежат в зале, собирает продукты под блюдо и бюджет и кладёт их в корзину.
Перед удалением товара из корзины он переспрашивает.

- Код агента: `lib/agents/shopper.js`. Это Gemini с function calling, до 6 шагов с инструментами из `lib/tools/`.
- API: `POST /api/agent/shopper` с телом `{ message, history }`, где `history` — до 10 последних сообщений.
  Ответ: `{ reply, actions, cartChanged }`. По `actions` интерфейс показывает плашки
  «Добавлено в корзину: …» и подсвечивает товары.
- История чата хранится в `sessionStorage` вкладки, это последние 10 сообщений.

## MCP

MCP-сервер магазина лежит в `mcp/server.js`. Он работает на официальном SDK `@modelcontextprotocol/sdk`,
транспорт stdio. Сервер запускается обычным Node, без Next.js. Переменные окружения он читает из `.env.local`
рядом с проектом, поэтому запускать его можно из любой папки.

```bash
npm run mcp
```

Инструменты (вся логика — в `lib/tools/`):

| Инструмент | Параметры | Что делает |
|---|---|---|
| `search_products` | `query`, `category?`, `tag?` | поиск товаров с ценой, скидкой и остатком |
| `get_product` | `product_id` | карточка товара: состав, остаток, место в зале |
| `locate_product` | `product_id` | ряд, полка и место товара в зале |
| `get_discounts` | — | действующие скидки |
| `add_to_cart` | `session_id?`, `product_id`, `qty` | добавить в корзину (с проверкой склада) |
| `get_cart` | `session_id?` | корзина с итогами и ссылкой `checkout_url` |
| `remove_from_cart` | `session_id?`, `product_id` | убрать товар из корзины |
| `search_knowledge` | `query`, `top_k?` | поиск по базе знаний (RAG): товары, доставка, возврат, оплата, рецепты |

Если `session_id` не передан, используется `mcp-demo`. Корзину, собранную через MCP, можно открыть
в браузере по адресу `checkout_url`, например http://localhost:3000/cart/mcp-demo. Кнопка «Оплатить»
привязывает эту корзину к браузеру и ведёт на `/checkout` (для этого должен работать `npm run dev`).

### Проверка через MCP Inspector

Из папки проекта:

```bash
npx @modelcontextprotocol/inspector node mcp/server.js
```

Откроется страница инспектора в браузере. Нажмите **Connect**, затем **Tools → List Tools** и вызовите,
например, `search_products` с `query: "молоко"`.

### Подключение к Claude Desktop

Откройте `claude_desktop_config.json`: Claude Desktop → Settings → Developer → Edit Config.
На Windows файл лежит в `%APPDATA%\Claude\`, на macOS — в `~/Library/Application Support/Claude/`.
Добавьте сервер и укажите **абсолютный** путь к `mcp/server.js`:

```json
{
  "mcpServers": {
    "bazaar3d": {
      "command": "node",
      "args": ["C:\\Users\\user\\Desktop\\Asolat\\ai-hw\\final project\\bazaar3d\\mcp\\server.js"]
    }
  }
}
```

На macOS/Linux путь пишется так: `"/Users/you/projects/bazaar3d/mcp/server.js"`. После сохранения
перезапустите Claude Desktop. Если `node` не находится, укажите в `command` полный путь
к `node.exe`, его можно узнать командой `where node`.
