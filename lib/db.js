import { neon } from "@neondatabase/serverless";

// Клиент создаётся лениво: так `next build` не падает, если DATABASE_URL ещё не задан.
let client = null;

export function getSql() {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error(
        "DATABASE_URL не задан. Скопируйте .env.example в .env.local и укажите строку подключения Neon."
      );
    }
    client = neon(url);
  }
  return client;
}

// Сбои сети, при которых запрос до базы даже не дошёл (соединение не установилось):
// такой запрос безопасно повторить, в том числе запись.
const CONNECT_ERRORS = new Set(["UND_ERR_CONNECT_TIMEOUT", "ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "ENETUNREACH", "EHOSTUNREACH"]);
const RETRIES = 2;

export function isConnectError(error) {
  const code = error?.sourceError?.cause?.code ?? error?.cause?.code ?? error?.code;
  return CONNECT_ERRORS.has(code);
}

// Использование: const rows = await sql`select * from products where id = ${id}`;
// При обрыве связи с Neon запрос повторяется до 2 раз (через 0,5 и 1 с).
export async function sql(strings, ...values) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await getSql()(strings, ...values);
    } catch (error) {
      if (attempt >= RETRIES || !isConnectError(error)) throw error;
      console.error(`[db] нет связи с базой, повтор ${attempt + 1} из ${RETRIES}`);
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
}

// Проверка подключения к базе.
export async function pingDb() {
  const rows = await sql`select 1 as ok`;
  return rows[0]?.ok === 1;
}
