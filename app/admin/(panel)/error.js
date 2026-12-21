"use client";

import ErrorScreen from "@/components/ErrorScreen";

// Ошибка в админке: меню слева остаётся, вместо раздела — экран с повтором.
export default function AdminError({ error, retry }) {
  return <ErrorScreen error={error} retry={retry} compact />;
}
