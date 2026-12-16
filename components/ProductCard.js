"use client";

import Image from "next/image";
import { formatUzs } from "@/lib/tools/pricing";
import { useCart } from "./CartProvider";
import QuantityStepper from "./QuantityStepper";

const LOW_STOCK = 10;

export default function ProductCard({ product }) {
  const { addItem, quantityOf, isPending, isHighlighted } = useCart();
  const highlighted = isHighlighted(product.id);
  const inCart = quantityOf(product.id);
  const pending = isPending(product.id);
  const outOfStock = product.stock <= 0;

  return (
    <article
      className={`group flex h-full flex-col rounded-[24px] bg-cream-50 p-2 shadow-soft transition duration-500 ease-[var(--ease-soft)] hover:-translate-y-1 hover:shadow-lift ${
        highlighted ? "ring-4 ring-apricot-300 ring-offset-2 ring-offset-cream-100" : "ring-1 ring-cream-300/80"
      }`}
    >
      <div className="relative aspect-square overflow-hidden rounded-[18px] bg-cream-200">
        <Image
          src={product.imageUrl}
          alt={product.name}
          fill
          unoptimized
          className={`object-cover transition duration-700 ease-out group-hover:scale-[1.06] ${outOfStock ? "opacity-40 grayscale" : ""}`}
        />
        {product.discount && (
          <span className="absolute left-2.5 top-2.5 flex h-12 w-12 -rotate-12 items-center justify-center rounded-full bg-terracotta-500 font-display text-sm font-semibold italic text-cream-50 shadow-soft transition duration-500 group-hover:rotate-0">
            −{product.discount.percent}%
          </span>
        )}
        {product.tags.length > 0 && (
          <div className="absolute bottom-2.5 left-2.5 right-2.5 flex flex-wrap gap-1">
            {product.tags.slice(0, 2).map((tag) => (
              <span key={tag} className="rounded-full bg-cream-50/90 px-2 py-0.5 text-[11px] font-medium text-cocoa-700 backdrop-blur">
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 px-2 pb-2 pt-3">
        <div className="flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sage-600">{product.brand}</p>
          <h3 className="mt-1 line-clamp-2 font-display text-[15px] font-semibold leading-snug text-cocoa-900">
            {product.name}
          </h3>
        </div>

        <div className="flex items-end justify-between gap-2">
          <div>
            <p className={`text-lg font-bold tabular-nums ${product.discount ? "text-terracotta-600" : "text-cocoa-900"}`}>
              {formatUzs(product.finalPriceUzs)}
              <span className="ml-1 text-xs font-medium text-cocoa-400">/ {product.unit}</span>
            </p>
            {product.discount && (
              <p className="text-xs text-cocoa-400 line-through tabular-nums">{formatUzs(product.priceUzs)}</p>
            )}
          </div>
          {!outOfStock && product.stock <= LOW_STOCK && (
            <p className="text-right text-xs font-medium text-apricot-500">
              Осталось {product.stock} {product.unit}
            </p>
          )}
        </div>

        {outOfStock ? (
          <button disabled className="h-10 rounded-full bg-cream-200 text-sm font-semibold text-cocoa-400">
            Нет в наличии
          </button>
        ) : inCart > 0 ? (
          <QuantityStepper productId={product.id} unit={product.unit} quantity={inCart} stock={product.stock} />
        ) : (
          <button
            type="button"
            onClick={() => addItem(product, 1)}
            disabled={pending}
            className="h-10 rounded-full bg-sage-700 text-sm font-semibold text-cream-50 transition duration-300 hover:bg-sage-800 hover:shadow-soft active:scale-[0.97] disabled:opacity-60"
          >
            {pending ? "Добавляем…" : "В корзину"}
          </button>
        )}
      </div>
    </article>
  );
}
