"use client";

import ErrorScreen from "@/components/ErrorScreen";

// Ошибка на любой странице магазина: шапка, корзина и чат остаются, вместо содержимого — экран с повтором.
export default function ShopError({ error, retry }) {
  return <ErrorScreen error={error} retry={retry} />;
}
