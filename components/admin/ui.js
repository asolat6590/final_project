// Общие мелочи админки (серверные и клиентские компоненты могут импортировать).

const dateTime = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Asia/Tashkent",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const dateOnly = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Tashkent", day: "numeric", month: "short", year: "numeric" });

export const formatDateTime = (iso) => (iso ? dateTime.format(new Date(iso)) : "—");
export const formatDate = (iso) => (iso ? dateOnly.format(new Date(iso)) : "—");

export function PageTitle({ title, accent, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <h1 className="animate-fade-up font-display text-3xl font-semibold tracking-tight text-cocoa-900 sm:text-4xl">
        {title} {accent && <em className="font-normal italic text-terracotta-500">{accent}</em>}
      </h1>
      {children}
    </div>
  );
}

export function Card({ className = "", children }) {
  return <section className={`rounded-[22px] bg-cream-50 p-5 shadow-soft ring-1 ring-cream-300/80 ${className}`}>{children}</section>;
}

export function CardTitle({ children, hint }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <h2 className="font-display text-lg font-semibold text-cocoa-900">{children}</h2>
      {hint && <span className="text-xs text-cocoa-400">{hint}</span>}
    </div>
  );
}

const STATUS = {
  paid: ["Оплачен", "bg-sage-100 text-sage-800"],
  pending: ["Ждёт оплаты", "bg-apricot-100 text-apricot-500"],
  cancelled: ["Отменён", "bg-cream-200 text-cocoa-500"],
  active: ["Действует", "bg-sage-100 text-sage-800"],
  scheduled: ["Запланирована", "bg-apricot-100 text-apricot-500"],
  ended: ["Выключена", "bg-cream-200 text-cocoa-500"],
};

export function StatusBadge({ status }) {
  const [label, cls] = STATUS[status] ?? [status, "bg-cream-200 text-cocoa-600"];
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>;
}

export function Skeleton({ className = "h-64" }) {
  return <div className={`animate-pulse rounded-[22px] bg-cream-300/50 ${className}`} />;
}
