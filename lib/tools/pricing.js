// Денежные расчёты и форматирование. Без обращений к базе — можно импортировать и в клиентских компонентах.
// Цена со скидкой считается здесь, а не в базе.

// Цена со скидкой, округлённая до 100 сум (так обычно пишут на ценниках в Узбекистане).
export function applyDiscount(priceUzs, percent = 0) {
  if (!percent) return priceUzs;
  return Math.round((priceUzs * (100 - percent)) / 100 / 100) * 100;
}

// 12500 → "12 500 сум"
export function formatUzs(amount) {
  const digits = Math.round(Number(amount)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${digits} сум`;
}

// 1.5, "кг" → "1,5 кг"
export function formatQuantity(quantity, unit) {
  return `${String(Number(quantity)).replace(".", ",")} ${unit}`;
}

// Шаг изменения количества в интерфейсе: весовой товар — по 0,5 кг, остальное — по 1.
export function quantityStep(unit) {
  return unit === "кг" ? 0.5 : 1;
}
