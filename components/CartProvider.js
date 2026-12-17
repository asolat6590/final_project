"use client";

// Состояние корзины на клиенте: загрузка, изменения через /api/cart, панель и уведомления.
// Сама логика (остатки, цены, итоги) — на сервере в lib/tools/cart.js.

import { createContext, Suspense, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

const CartContext = createContext(null);

const EMPTY = { items: [], itemCount: 0, subtotalUzs: 0, discountUzs: 0, totalUzs: 0, hasStockProblems: false };

export function CartProvider({ children }) {
  const [cart, setCart] = useState(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [pendingIds, setPendingIds] = useState(() => new Set());
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const [highlighted, setHighlighted] = useState(() => new Set());
  // Товары, к которым помощник предложил провести в 3D-зале (не гаснет по таймеру, его закрывает покупатель).
  const [guide, setGuide] = useState({ ids: [], at: 0 });
  const highlightTimer = useRef(null);
  const router = useRouter();
  const pathnameRef = useRef(null); // текущий адрес, его записывает <CartSync>
  const loadSeq = useRef(0);

  const notify = useCallback((message, tone = "info") => {
    clearTimeout(toastTimer.current);
    setToast({ message, tone, key: Date.now() });
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  // Перезагрузить корзину с сервера; ответ устаревшего запроса игнорируем.
  const reload = useCallback(async () => {
    const seq = ++loadSeq.current;
    try {
      const res = await fetch("/api/cart", { cache: "no-store" });
      const data = res.ok ? await res.json() : EMPTY;
      if (seq === loadSeq.current) setCart(data);
    } catch {
      // нет сети — оставляем то, что было
    } finally {
      if (seq === loadSeq.current) setLoaded(true);
    }
  }, []);

  const mutate = useCallback(
    async (productId, url, init) => {
      setPendingIds((s) => new Set(s).add(productId));
      try {
        const res = await fetch(url, {
          ...init,
          headers: { "Content-Type": "application/json" },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          notify(data.error || "Не удалось обновить корзину", "error");
          return false;
        }
        loadSeq.current++; // ответ изменения новее любой идущей загрузки
        setCart(data);
        // Эти страницы рендерятся на сервере — обновляем их после изменений.
        const path = pathnameRef.current ?? "";
        if (path === "/checkout" || path.startsWith("/cart/")) router.refresh();
        return true;
      } catch {
        notify("Нет связи с сервером", "error");
        return false;
      } finally {
        setPendingIds((s) => {
          const next = new Set(s);
          next.delete(productId);
          return next;
        });
      }
    },
    [notify, router]
  );

  // silent: без всплывающего сообщения (в 3D-зале товар сам «улетает» в корзину). Ошибки показываем всегда.
  const addItem = useCallback(
    async (product, quantity = 1, { silent = false } = {}) => {
      const ok = await mutate(product.id, "/api/cart/items", {
        method: "POST",
        body: JSON.stringify({ productId: product.id, quantity }),
      });
      if (ok && !silent) notify(`«${product.name}» в корзине`, "success");
      return ok;
    },
    [mutate, notify]
  );

  const setQuantity = useCallback(
    (productId, quantity) =>
      mutate(productId, `/api/cart/items/${productId}`, {
        method: "PATCH",
        body: JSON.stringify({ quantity: Math.max(0, Math.round(quantity * 10) / 10) }),
      }),
    [mutate]
  );

  const removeItem = useCallback(
    (productId) => mutate(productId, `/api/cart/items/${productId}`, { method: "DELETE" }),
    [mutate]
  );

  // Корзину изменили не через панель (например, ИИ-помощник) — перечитать её и обновить серверные страницы.
  const refreshCart = useCallback(async () => {
    await reload();
    const path = pathnameRef.current ?? "";
    if (path === "/checkout" || path.startsWith("/cart/")) router.refresh();
  }, [reload, router]);

  // Подсветить товары в каталоге (например, те, что помощник нашёл или положил в корзину).
  const highlightProducts = useCallback((ids) => {
    clearTimeout(highlightTimer.current);
    setHighlighted(new Set(ids));
    highlightTimer.current = setTimeout(() => setHighlighted(new Set()), 10000);
  }, []);

  const guideTo = useCallback((ids) => setGuide({ ids: [...new Set(ids)], at: Date.now() }), []);
  const clearGuide = useCallback(() => setGuide({ ids: [], at: Date.now() }), []);

  const value = {
    cart,
    loaded,
    isOpen,
    openCart: () => setIsOpen(true),
    closeCart: () => setIsOpen(false),
    addItem,
    setQuantity,
    removeItem,
    isPending: (productId) => pendingIds.has(productId),
    refreshCart,
    highlightProducts,
    isHighlighted: (productId) => highlighted.has(productId),
    highlightedIds: [...highlighted],
    guide,
    guideTo,
    clearGuide,
    quantityOf: (productId) => cart.items.find((i) => i.productId === productId)?.quantity ?? 0,
  };

  return (
    <CartContext.Provider value={value}>
      {/* Чтение адреса вынесено в лист под Suspense, чтобы не мешать пререндеру страниц. */}
      <Suspense fallback={null}>
        <CartSync pathnameRef={pathnameRef} reload={reload} />
      </Suspense>
      {children}
      {toast && (
        <div
          key={toast.key}
          role="status"
          className={`fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-full px-5 py-3 text-sm font-medium shadow-lg ${
            toast.tone === "error" ? "bg-red-600 text-cream-50" : "bg-cocoa-800 text-cream-50"
          }`}
        >
          {toast.message}
        </div>
      )}
    </CartContext.Provider>
  );
}

// Загружает корзину при открытии сайта и при каждом переходе между страницами:
// её могли изменить в другом месте (другая вкладка, MCP, страница /cart/[sessionId]).
function CartSync({ pathnameRef, reload }) {
  const pathname = usePathname();
  useEffect(() => {
    pathnameRef.current = pathname;
    reload();
  }, [pathname, pathnameRef, reload]);
  return null;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart нужно использовать внутри <CartProvider>");
  return ctx;
}
