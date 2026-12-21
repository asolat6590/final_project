"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";

const UNITS = ["шт", "кг", "л"];
const SUGGESTED_TAGS = ["веган", "вегетарианское", "без глютена", "без сахара", "детское", "халяль", "местное"];
const MAX_SIDE = 1600; // крупные фото уменьшаем в браузере, чтобы не упереться в лимит запроса (4 МБ)

/** Уменьшить фото перед отправкой: длинная сторона до 1600 px, JPEG. Мелкие файлы отправляем как есть. */
async function shrink(file) {
  if (file.size < 1.5 * 1024 * 1024 && !/heic|heif/i.test(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const k = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * k);
    canvas.height = Math.round(bitmap.height * k);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b || file), "image/jpeg", 0.9));
  } catch {
    return file;
  }
}

const emptyForm = (categories) => ({
  name: "",
  brand: "",
  categoryId: String(categories[0]?.id ?? ""),
  unit: "шт",
  priceUzs: "",
  stock: "0",
  description: "",
  composition: "",
  tags: [],
  imageUrl: "",
});

const fromProduct = (p) => ({
  name: p.name,
  brand: p.brand,
  categoryId: String(p.category.id),
  unit: p.unit,
  priceUzs: String(p.priceUzs),
  stock: String(p.stock),
  description: p.description ?? "",
  composition: p.composition ?? "",
  tags: p.tags ?? [],
  imageUrl: p.imageUrl ?? "",
});

/**
 * Окно «Новый товар» / «Изменить товар». product = null — создание.
 * onDone(message) вызывается после сохранения.
 */
export default function ProductEditor({ product, categories, onClose, onDone }) {
  const router = useRouter();
  const isNew = !product;
  const [initial] = useState(() => (isNew ? emptyForm(categories) : fromProduct(product)));
  const [form, setForm] = useState(initial);
  const [file, setFile] = useState(null); // новое фото, ещё не загруженное
  const [preview, setPreview] = useState("");
  const [fit, setFit] = useState("cover");
  const [dragging, setDragging] = useState(false);
  const [state, setState] = useState({ saving: false, error: "" });
  const [tagInput, setTagInput] = useState("");
  const fileInput = useRef(null);
  const firstField = useRef(null);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const category = categories.find((c) => String(c.id) === form.categoryId);
  const shownImage = preview || form.imageUrl || (category ? `/placeholders/${category.slug}.svg` : "");

  useEffect(() => {
    firstField.current?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  function pickFile(f) {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      setState({ saving: false, error: "Нужна картинка: JPG, PNG или WebP" });
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setState({ saving: false, error: "" });
  }

  function addTag(raw) {
    const tag = raw.trim().toLowerCase();
    if (tag && !form.tags.includes(tag)) setForm((f) => ({ ...f, tags: [...f.tags, tag] }));
    setTagInput("");
  }
  const toggleTag = (tag) =>
    setForm((f) => ({ ...f, tags: f.tags.includes(tag) ? f.tags.filter((t) => t !== tag) : [...f.tags, tag] }));

  async function save(e) {
    e.preventDefault();
    setState({ saving: true, error: "" });
    try {
      let imageUrl = form.imageUrl;
      if (file) {
        const body = new FormData();
        body.append("file", await shrink(file), file.name || "photo.jpg");
        body.append("fit", fit);
        const r = await fetch("/api/admin/images", { method: "POST", body });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || "Не удалось загрузить фото");
        imageUrl = data.url;
      }

      const tags = tagInput.trim() ? [...new Set([...form.tags, tagInput.trim().toLowerCase()])] : form.tags;
      const all = {
        name: form.name,
        brand: form.brand,
        categoryId: Number(form.categoryId),
        unit: form.unit,
        priceUzs: Number(form.priceUzs.replace(/\s/g, "")),
        stock: Number(form.stock || 0),
        description: form.description,
        composition: form.composition,
        tags,
        ...(imageUrl ? { imageUrl } : {}),
      };
      // при правке отправляем только изменённое
      const body = isNew
        ? all
        : Object.fromEntries(
            Object.entries(all).filter(([k, v]) => {
              const before = k === "categoryId" ? Number(initial.categoryId) : k === "priceUzs" || k === "stock" ? Number(initial[k]) : initial[k];
              return JSON.stringify(v) !== JSON.stringify(before);
            })
          );
      if (!isNew && !Object.keys(body).length) {
        onClose();
        return;
      }

      const r = await fetch(isNew ? "/api/admin/products" : `/api/admin/products/${product.id}`, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || "Не удалось сохранить");
      const saved = data.product;
      const aisle = categories.find((c) => c.id === saved.categoryId)?.aisle;
      router.refresh();
      onDone(
        isNew
          ? `«${saved.name}» добавлен: ряд ${aisle}, полка ${saved.shelf}, место ${saved.slot}`
          : `«${saved.name}» сохранён`
      );
    } catch (error) {
      setState({ saving: false, error: error.message });
    }
  }

  const field =
    "w-full rounded-xl border border-cream-300 bg-cream-100 px-3 text-sm text-cocoa-900 outline-none transition placeholder:text-cocoa-300 focus:border-sage-500 focus:bg-cream-50 focus:ring-4 focus:ring-sage-100";
  const label = "mb-1 block text-xs font-medium text-cocoa-500";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-cocoa-900/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        onSubmit={save}
        role="dialog"
        aria-modal="true"
        aria-label={isNew ? "Новый товар" : `Изменить: ${product.name}`}
        className="flex max-h-[100dvh] w-full max-w-3xl animate-fade-up flex-col overflow-hidden bg-cream-50 shadow-float sm:max-h-[92vh] sm:rounded-[28px]"
      >
        <header className="flex items-center justify-between border-b border-cream-200 px-5 py-4 sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sage-600">{isNew ? "Каталог" : `Товар #${product.id}`}</p>
            <h2 className="font-display text-2xl font-semibold text-cocoa-900">{isNew ? "Новый товар" : "Изменить товар"}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Закрыть" className="rounded-full p-2 text-cocoa-400 transition hover:bg-cream-200 hover:text-cocoa-700">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </header>

        <div className="grid flex-1 gap-5 overflow-y-auto px-5 py-5 sm:grid-cols-[220px_1fr] sm:px-6">
          {/* Фото */}
          <div>
            <span className={label}>Фото</span>
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                pickFile(e.dataTransfer.files?.[0]);
              }}
              className={`group relative block aspect-square w-full overflow-hidden rounded-[18px] bg-cream-200 ring-2 transition ${
                dragging ? "ring-sage-500" : "ring-transparent hover:ring-cream-300"
              }`}
            >
              {shownImage && (
                <Image
                  src={shownImage}
                  alt=""
                  fill
                  unoptimized
                  className={fit === "contain" && preview ? "bg-white object-contain" : "object-cover"}
                />
              )}
              <span className="absolute inset-x-2 bottom-2 rounded-full bg-cocoa-900/75 px-3 py-1.5 text-center text-xs font-medium text-cream-50 backdrop-blur transition group-hover:bg-cocoa-900/90">
                {preview || form.imageUrl ? "Заменить фото" : "Загрузить фото"}
              </span>
            </button>
            <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="hidden" onChange={(e) => pickFile(e.target.files?.[0])} />
            <p className="mt-2 text-xs text-cocoa-400">JPG, PNG или WebP. Можно перетащить файл. Будет сохранено как квадрат 600×600.</p>
            {preview && (
              <label className="mt-2 flex cursor-pointer items-start gap-2 text-xs text-cocoa-600">
                <input type="checkbox" checked={fit === "contain"} onChange={(e) => setFit(e.target.checked ? "contain" : "cover")} className="mt-0.5 h-4 w-4 accent-sage-700" />
                Вписать целиком на белом фоне (для упаковок), а не обрезать
              </label>
            )}
            {preview && (
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  setPreview("");
                }}
                className="mt-2 text-xs text-terracotta-600 hover:underline"
              >
                Отменить новое фото
              </button>
            )}
          </div>

          {/* Поля */}
          <div className="grid content-start gap-3 sm:grid-cols-2">
            <label className="sm:col-span-2">
              <span className={label}>Название *</span>
              <input ref={firstField} value={form.name} onChange={set("name")} required maxLength={120} placeholder="Например: Ряженка 4%, 500 мл" className={`${field} h-10`} />
            </label>
            <label>
              <span className={label}>Бренд / производитель *</span>
              <input value={form.brand} onChange={set("brand")} required maxLength={80} placeholder="Musaffo" className={`${field} h-10`} />
            </label>
            <label>
              <span className={label}>Раздел *</span>
              <select value={form.categoryId} onChange={set("categoryId")} className={`${field} h-10`}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · ряд {c.aisle}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className={label}>Цена, сум *</span>
              <input
                value={form.priceUzs}
                onChange={(e) => setForm((f) => ({ ...f, priceUzs: e.target.value.replace(/[^\d\s]/g, "") }))}
                required
                inputMode="numeric"
                placeholder="12 500"
                className={`${field} h-10 tabular-nums`}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label>
                <span className={label}>За</span>
                <select value={form.unit} onChange={set("unit")} className={`${field} h-10`}>
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className={label}>Остаток</span>
                <input value={form.stock} onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value.replace(/\D/g, "") }))} inputMode="numeric" className={`${field} h-10 tabular-nums`} />
              </label>
            </div>
            <label className="sm:col-span-2">
              <span className={label}>Описание</span>
              <textarea value={form.description} onChange={set("description")} rows={2} maxLength={1000} placeholder="Коротко: что это и для чего" className={`${field} resize-y py-2`} />
            </label>
            <label className="sm:col-span-2">
              <span className={label}>Состав</span>
              <textarea value={form.composition} onChange={set("composition")} rows={2} maxLength={1000} placeholder="Молоко нормализованное, закваска" className={`${field} resize-y py-2`} />
            </label>
            <div className="sm:col-span-2">
              <span className={label}>Теги</span>
              <div className="flex flex-wrap gap-1.5">
                {[...new Set([...SUGGESTED_TAGS, ...form.tags])].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleTag(t)}
                    aria-pressed={form.tags.includes(t)}
                    className={`rounded-full px-3 py-1 text-xs transition ${
                      form.tags.includes(t) ? "bg-sage-700 text-cream-50" : "bg-cream-200 text-cocoa-600 hover:bg-cream-300"
                    }`}
                  >
                    {t}
                  </button>
                ))}
                <input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addTag(tagInput);
                    }
                  }}
                  onBlur={() => tagInput && addTag(tagInput)}
                  placeholder="+ свой тег"
                  maxLength={30}
                  className="h-7 w-28 rounded-full border border-dashed border-cream-300 bg-transparent px-3 text-xs outline-none focus:border-sage-500"
                />
              </div>
            </div>
            {isNew && (
              <p className="text-xs text-cocoa-400 sm:col-span-2">
                Место на полке в 3D-зале подберётся само — в ряду раздела «{category?.name}».
              </p>
            )}
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-cream-200 px-5 py-4 sm:px-6">
          {state.error && (
            <p role="alert" className="mr-auto max-w-md text-sm text-terracotta-700">
              {state.error}
            </p>
          )}
          <button type="button" onClick={onClose} className="h-11 rounded-full px-5 text-sm text-cocoa-600 transition hover:bg-cream-200">
            Отмена
          </button>
          <button
            type="submit"
            disabled={state.saving}
            className="h-11 rounded-full bg-sage-700 px-6 text-sm font-semibold text-cream-50 shadow-soft transition hover:bg-sage-800 disabled:opacity-60"
          >
            {state.saving ? (file ? "Загружаю фото…" : "Сохраняю…") : isNew ? "Добавить в каталог" : "Сохранить"}
          </button>
        </footer>
      </form>
    </div>
  );
}
