// Загружает .env.local до импорта остальных модулей (ES-модули выполняются в порядке import).
// .env.local ищем рядом с проектом, а не в текущей папке: клиент может запустить сервер откуда угодно.
// quiet: true — dotenv иначе печатает сообщение в stdout, а stdout занят протоколом MCP.
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

dotenv.config({
  path: fileURLToPath(new URL("../.env.local", import.meta.url)),
  quiet: true,
});
