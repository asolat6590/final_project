import Image from "next/image";
import { formatQuantity, formatUzs } from "@/lib/tools/pricing";
import { plural } from "@/lib/plural";

// Состав заказа (только просмотр). Используется на /checkout и /cart/[sessionId].
export default function OrderItems({ cart }) {
  return (
    <section className="overflow-hidden rounded-[24px] border border-cream-300/80 bg-cream-50 shadow-soft">
      <h2 className="border-b border-cream-200 bg-cream-100/60 px-5 py-4 font-display text-lg font-semibold text-cocoa-900">
        Состав заказа · {cart.items.length} {plural(cart.items.length, ["позиция", "позиции", "позиций"])}
      </h2>
      <ul className="divide-y divide-cream-200">
        {cart.items.map((item) => (
          <li key={item.productId} className="flex items-center gap-4 px-5 py-4">
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-cream-200">
              <Image src={item.imageUrl} alt="" fill unoptimized className="object-cover" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-cocoa-900">{item.name}</p>
              <p className="text-xs text-cocoa-500">
                {formatQuantity(item.quantity, item.unit)} × {formatUzs(item.finalPriceUzs)}
                {item.discount && (
                  <span className="ml-1.5 rounded bg-terracotta-50 px-1 font-semibold text-terracotta-600">
                    −{item.discount.percent}%
                  </span>
                )}
              </p>
              {item.exceedsStock && (
                <p className="mt-1 text-xs font-medium text-red-600">
                  На складе только {formatQuantity(item.stock, item.unit)}
                </p>
              )}
            </div>
            <div className="text-right">
              <p className="text-sm font-bold text-cocoa-900 tabular-nums">{formatUzs(item.lineTotalUzs)}</p>
              {item.lineSubtotalUzs > item.lineTotalUzs && (
                <p className="text-xs text-cocoa-400 line-through tabular-nums">{formatUzs(item.lineSubtotalUzs)}</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
