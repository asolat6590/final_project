"use client";

// 3D-зал целиком: <Canvas> + интерфейс поверх. Связан с магазином через ту же корзину (useCart → /api/cart),
// подсказки помощника (guide) и оплату (PayButton → /api/checkout → Stripe Checkout).
// Грузится только в браузере (next/dynamic, ssr: false) — three.js читает window.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { useCart } from "@/components/CartProvider";
import { EYE_HEIGHT, RACK, START, buildLayout } from "./layout";
import StoreScene from "./StoreScene";
import { shapeFor } from "./shapes";
import { Basket, CheckoutModal, DPad, Hint, InfoCard, PriceTag } from "./StoreHud";

function detectTouch() {
  return window.matchMedia("(pointer: coarse)").matches && !window.matchMedia("(pointer: fine)").matches;
}

/** Точка «лица» товара на полке — откуда стартует полёт в корзину. */
function frontOf(hitbox) {
  const { min, max, side } = hitbox;
  return [(min[0] + max[0]) / 2, min[1] + 0.15, hitbox.placement.z + side * (RACK.depth / 2)];
}

export default function StoreExperience({ products, categories }) {
  const { addItem, cart, guide, clearGuide, quantityOf, isPending, openCart } = useCart();
  const layout = useMemo(() => buildLayout(products, categories), [products, categories]);
  const [isTouch] = useState(detectTouch);
  const [lockFailed, setLockFailed] = useState(false);
  const mode = isTouch || lockFailed ? "free" : "lock";

  const [phase, setPhase] = useState("intro"); // intro | inside
  const [locked, setLocked] = useState(false);
  const [unlockedAt, setUnlockedAt] = useState(0);
  const [canResume, setCanResume] = useState(true);
  const [aim, setAim] = useState(null); // hitbox под прицелом
  const [selected, setSelected] = useState(null); // hitbox, выбранный тапом
  const [infoId, setInfoId] = useState(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [zone, setZone] = useState("У входа");
  const [maxDpr] = useState(() => Math.min(1.5, window.devicePixelRatio || 1));
  const [dpr, setDpr] = useState(maxDpr);
  const [fps, setFps] = useState(null);
  const [bump, setBump] = useState(0);
  const [guideDismissedAt, setGuideDismissedAt] = useState(0);
  const player = useRef(null);
  const basketRef = useRef(null);
  const flyLayer = useRef(null);

  const active = phase === "inside" && (mode === "free" || locked);
  const focus = selected ?? aim; // товар, чей ценник показываем
  const infoProduct = infoId ? products.find((p) => p.id === infoId) : null;

  // Подсказка помощника: товары из locate_product / add_to_cart.
  const guideIds = useMemo(() => (guide.at > guideDismissedAt ? guide.ids : []), [guide, guideDismissedAt]);
  const guidePlacements = useMemo(() => layout.placements.filter((pl) => guideIds.includes(pl.product.id)), [layout, guideIds]);

  // Последние значения — для обработчиков из цикла отрисовки и клавиатуры.
  const live = useRef({});
  useEffect(() => {
    live.current = { aim, focus, guidePlacements, locked, checkoutOpen, infoId };
  });

  /** Анимация: кружок цвета товара летит дугой от полки в корзину внизу экрана. */
  const fly = useCallback((hitbox) => {
    const layer = flyLayer.current;
    const target = basketRef.current?.getBoundingClientRect();
    if (!layer || !target) return;
    const from = player.current?.screenOf(frontOf(hitbox));
    const layerRect = layer.getBoundingClientRect();
    const sx = (from?.visible ? from.x : layerRect.left + layerRect.width / 2) - layerRect.left;
    const sy = (from?.visible ? from.y : layerRect.top + layerRect.height / 2) - layerRect.top;
    const tx = target.left + target.width / 2 - layerRect.left;
    const ty = target.top + target.height / 2 - layerRect.top;
    const { product } = hitbox.placement;
    const dot = document.createElement("div");
    dot.textContent = product.name[0];
    dot.className =
      "pointer-events-none absolute left-0 top-0 flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-bold text-white shadow-lift ring-4 ring-white/70";
    dot.style.backgroundColor = shapeFor(product).color;
    dot.style.textShadow = "0 1px 2px rgba(0,0,0,.35)";
    layer.appendChild(dot);
    const lift = Math.min(160, Math.abs(ty - sy) * 0.5 + 60);
    const anim = dot.animate(
      [
        { transform: `translate(${sx - 24}px, ${sy - 24}px) scale(0.6) rotate(0deg)`, opacity: 0 },
        { transform: `translate(${sx - 24}px, ${sy - 24}px) scale(1.15) rotate(-8deg)`, opacity: 1, offset: 0.12 },
        { transform: `translate(${(sx + tx) / 2 - 24}px, ${Math.min(sy, ty) - lift - 24}px) scale(0.95) rotate(12deg)`, offset: 0.55 },
        { transform: `translate(${tx - 24}px, ${ty - 24}px) scale(0.35) rotate(30deg)`, opacity: 0.9 },
      ],
      { duration: 680, easing: "cubic-bezier(.45,.05,.35,1)" }
    );
    anim.onfinish = () => {
      dot.remove();
      setBump((b) => b + 1);
    };
  }, []);

  /** Взять товар с полки: анимация + тот же API корзины, что и в каталоге. */
  const take = useCallback(
    (hitbox) => {
      const product = hitbox?.placement.product;
      if (!product || product.stock <= 0) return;
      fly(hitbox);
      addItem(product, 1, { silent: true });
    },
    [addItem, fly]
  );

  const guideMe = useCallback(() => {
    const targets = live.current.guidePlacements;
    if (targets?.length && player.current?.goToNearest(targets)) setSelected(null);
  }, []);

  const resume = useCallback(() => {
    if (mode !== "lock") return;
    player.current?.lock().then((ok) => {
      if (!ok && Date.now() - unlockedAt > 1500) {
        setLockFailed(true);
        setPhase("inside");
      }
    });
  }, [mode, unlockedAt]);

  const closeCheckout = useCallback(() => {
    setCheckoutOpen(false);
    resume();
  }, [resume]);

  const events = useMemo(
    () => ({
      onAim: (hb) => setAim(hb),
      onUse: () => {
        const { focus: f, checkoutOpen: open } = live.current;
        if (!open) take(f);
      },
      onInfo: () => {
        const { focus: f, infoId: current } = live.current;
        if (current) setInfoId(null);
        else if (f) setInfoId(f.placement.product.id);
      },
      onSelect: (hb) => setSelected(hb),
      onZone: setZone,
      onNearCheckout: (near) => {
        // Подошли к кассе — открываем окно оплаты (и отпускаем мышь, чтобы можно было нажать «Оплатить»).
        if (near) {
          setCheckoutOpen(true);
          setSelected(null);
          setInfoId(null);
          if (document.pointerLockElement) document.exitPointerLock();
        }
      },
      onGuide: guideMe,
      onLockChange: (isLocked) => {
        setLocked(isLocked);
        if (isLocked) {
          setPhase("inside");
        } else {
          setAim(null);
          setUnlockedAt(Date.now());
          setCanResume(false);
        }
      },
    }),
    [take, guideMe]
  );

  // Браузер не даёт снова захватить мышь сразу после Esc — кнопка «Продолжить» ждёт секунду.
  useEffect(() => {
    if (!unlockedAt) return;
    const t = setTimeout(() => setCanResume(true), 1100);
    return () => clearTimeout(t);
  }, [unlockedAt]);

  // Esc закрывает карточку состава и окно кассы (в режиме без захвата мыши).
  useEffect(() => {
    const onKey = (e) => {
      if (e.code !== "Escape") return;
      setInfoId(null);
      setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Счётчик кадров и отладка: /store?fps (window.__bzPlayer — управление игроком из консоли).
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("fps")) return;
    window.__bzPlayer = () => player.current;
    window.__bzLayout = layout;
    let frames = 0;
    let last = performance.now();
    let raf;
    const loop = (now) => {
      frames++;
      if (now - last >= 1000) {
        const value = Math.round((frames * 1000) / (now - last));
        window.__bzFps = value;
        setFps(value);
        frames = 0;
        last = now;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      delete window.__bzPlayer;
      delete window.__bzLayout;
    };
  }, [layout]);

  function enter() {
    if (mode === "lock") resume();
    else setPhase("inside");
  }

  const paused = mode === "lock" && !locked && !checkoutOpen;
  const nearestGuide = guidePlacements[0];
  const setKey = useCallback((code, down) => player.current?.setKey(code, down), []);

  return (
    <div className="relative h-full w-full select-none overflow-hidden">
      <Canvas
        dpr={dpr}
        flat
        camera={{ fov: 70, near: 0.05, far: 40, position: [START.x, EYE_HEIGHT, START.z] }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        style={{ touchAction: "none" }}
        className={mode === "free" && phase === "inside" ? "cursor-grab active:cursor-grabbing" : ""}
      >
        <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(maxDpr)} flipflops={3} onFallback={() => setDpr(1)} />
        <StoreScene
          ref={player}
          layout={layout}
          mode={mode}
          active={active && !checkoutOpen}
          events={events}
          aim={aim}
          selected={selected}
          highlightedIds={guideIds}
        />
      </Canvas>

      {/* Слой для летящих товаров */}
      <div ref={flyLayer} className="pointer-events-none absolute inset-0 z-[15] overflow-hidden" />

      {phase === "inside" && (
        <>
          {/* Где мы */}
          <div className="pointer-events-none absolute left-3 top-3 flex animate-fade-in items-center gap-2 rounded-full bg-cream-50/90 px-3.5 py-1.5 text-sm font-medium text-cocoa-800 shadow-soft backdrop-blur sm:left-5 sm:top-5">
            <span className="h-2 w-2 rounded-full bg-sage-500" />
            {zone}
          </div>

          {/* Прицел */}
          {(mode === "free" || locked) && !checkoutOpen && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
              <div className={`h-2.5 w-2.5 rounded-full border-2 transition duration-150 ${aim ? "scale-150 border-apricot-300 bg-apricot-300/40" : "border-cream-50/90 bg-cocoa-900/20"}`} />
            </div>
          )}

          {/* Помощник показал товары: подсветка + дорожка на полу + «Отвести меня» */}
          {nearestGuide && !checkoutOpen && (
            <div className="absolute left-1/2 top-14 z-10 flex w-[min(94%,480px)] -translate-x-1/2 animate-fade-up items-center gap-3 rounded-2xl bg-cocoa-900/90 px-4 py-2.5 text-sm text-cream-50 shadow-lift backdrop-blur sm:top-5">
              <span className="text-lg text-apricot-300" aria-hidden="true">
                ➜
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  {guidePlacements.length === 1 ? nearestGuide.product.name : `Помощник показал ${guidePlacements.length} товара`}
                </span>
                <span className="block truncate text-cream-300">
                  {guidePlacements.length === 1
                    ? `ряд ${nearestGuide.aisle}, полка ${nearestGuide.shelf}, место ${nearestGuide.slot}`
                    : guidePlacements.map((pl) => pl.product.name).join(", ")}
                </span>
              </span>
              {mode === "lock" && locked ? (
                <span className="shrink-0 rounded-full bg-cream-50/15 px-2.5 py-1 text-xs">G — отвести</span>
              ) : (
                <button type="button" onClick={guideMe} className="shrink-0 rounded-full bg-terracotta-500 px-3.5 py-1.5 text-xs font-semibold transition hover:bg-terracotta-600">
                  Отвести меня
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setGuideDismissedAt(Date.now());
                  clearGuide();
                }}
                aria-label="Скрыть подсказку"
                className="shrink-0 rounded-full p-1 text-cream-300 hover:bg-cream-50/10"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
          )}

          {/* Ценник товара */}
          {focus && !checkoutOpen && (
            <PriceTag
              product={focus.placement.product}
              inCart={quantityOf(focus.placement.product.id)}
              lockMode={mode === "lock"}
              pending={isPending(focus.placement.product.id)}
              onTake={() => take(focus)}
              onInfo={() => setInfoId(focus.placement.product.id)}
              onClose={selected ? () => setSelected(null) : null}
            />
          )}

          {infoProduct && !checkoutOpen && <InfoCard product={infoProduct} location={infoProduct.location} onClose={() => setInfoId(null)} />}

          {mode === "free" && !checkoutOpen && <DPad onKey={setKey} />}

          <Basket ref={basketRef} cart={cart} bump={bump} onOpen={openCart} clickable={!(mode === "lock" && locked)} />

          {lockFailed && !isTouch && !infoProduct && (
            <div className="pointer-events-none absolute right-3 top-14 hidden max-w-[260px] animate-fade-in rounded-2xl bg-cocoa-900/75 px-3.5 py-2 text-xs text-cream-50 backdrop-blur sm:right-5 sm:top-5 sm:block">
              Мышь не захватилась: смотрите перетаскиванием, ходите стрелками или WASD, I — состав
            </div>
          )}
        </>
      )}

      {fps != null && (
        <div className="pointer-events-none absolute bottom-20 right-3 rounded-full bg-cocoa-900/80 px-3 py-1 font-mono text-xs text-cream-50">{fps} FPS</div>
      )}

      {checkoutOpen && <CheckoutModal cart={cart} onClose={closeCheckout} />}

      {/* Подсказка перед входом и пауза */}
      {(phase === "intro" || paused) && (
        <div className="absolute inset-0 z-20 flex animate-fade-in items-center justify-center bg-cocoa-900/35 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md animate-fade-up rounded-[28px] bg-cream-50 p-6 shadow-float sm:p-7">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sage-600">{phase === "intro" ? "3D-зал" : "Пауза"}</p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-cocoa-900 sm:text-3xl">
              {phase === "intro" ? (
                <>
                  Добро пожаловать <em className="font-normal italic text-terracotta-500">в зал</em>
                </>
              ) : (
                "Вы вышли из обзора"
              )}
            </h2>
            <ul className="mt-4 space-y-2 text-sm text-cocoa-700">
              {mode === "free" ? (
                <>
                  <Hint k="Стрелки на экране">идти вперёд, назад, вбок</Hint>
                  <Hint k="Тап по полу">идти туда (стеллажи обойдём сами)</Hint>
                  <Hint k="Свайп">посмотреть вокруг</Hint>
                  <Hint k="Тап по товару">ценник, «В корзину», состав</Hint>
                </>
              ) : (
                <>
                  <Hint k="W A S D / ↑ ↓">идти</Hint>
                  <Hint k="Мышь · ← →">смотреть и поворачивать</Hint>
                  <Hint k="Клик или E">товар под прицелом — в корзину</Hint>
                  <Hint k="I">состав товара</Hint>
                  <Hint k="Esc">пауза: корзина, чат</Hint>
                </>
              )}
            </ul>
            <button
              type="button"
              onClick={enter}
              disabled={phase === "inside" && !canResume}
              className="mt-6 h-12 w-full rounded-full bg-sage-700 text-sm font-semibold text-cream-50 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:bg-sage-800 disabled:translate-y-0 disabled:opacity-60"
            >
              {phase === "intro" ? "Войти в зал" : canResume ? "Продолжить" : "Секунду…"}
            </button>
            <p className="mt-3 text-center text-xs text-cocoa-400">Касса — в конце зала: подойдите, и откроется оплата</p>
          </div>
        </div>
      )}
    </div>
  );
}
