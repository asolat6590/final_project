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

// Использование: const rows = await sql`select * from products where id = ${id}`;
export function sql(strings, ...values) {
  return getSql()(strings, ...values);
}

// Проверка подключения к базе.
export async function pingDb() {
  const rows = await sql`select 1 as ok`;
  return rows[0]?.ok === 1;
}
