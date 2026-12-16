import { formatUzs } from "@/lib/tools/pricing";

// Итоги корзины: товары, скидка, итого. Используется в панели корзины и на /checkout.
export default function CartTotals({ cart }) {
  return (
    <dl className="space-y-1.5 text-sm">
      <div className="flex justify-between text-cocoa-600">
        <dt>Товары</dt>
        <dd className="tabular-nums">{formatUzs(cart.subtotalUzs)}</dd>
      </div>
      {cart.discountUzs > 0 && (
        <div className="flex justify-between text-terracotta-600">
          <dt>Скидка</dt>
          <dd className="tabular-nums">−{formatUzs(cart.discountUzs)}</dd>
        </div>
      )}
      <div className="flex justify-between pt-1.5 text-base font-bold text-cocoa-900">
        <dt>Итого</dt>
        <dd className="tabular-nums">{formatUzs(cart.totalUzs)}</dd>
      </div>
    </dl>
  );
}
