"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [state, setState] = useState({ loading: false, error: "" });

  async function submit(event) {
    event.preventDefault();
    setState({ loading: true, error: "" });
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    }).catch(() => null);
    const data = await response?.json().catch(() => ({}));
    if (!response?.ok) {
      setState({ loading: false, error: data?.error || "Не удалось войти" });
      return;
    }
    router.replace("/admin");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-cocoa-700">Пароль</span>
        <input
          type="password"
          autoComplete="current-password"
          autoFocus
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-12 w-full rounded-2xl border border-cream-300 bg-cream-100 px-4 text-cocoa-900 outline-none transition focus:border-sage-500 focus:bg-cream-50 focus:ring-4 focus:ring-sage-100"
        />
      </label>
      {state.error && (
        <p role="alert" className="animate-fade-in rounded-xl bg-terracotta-50 p-3 text-sm text-terracotta-700">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={state.loading || !password}
        className="h-12 w-full rounded-full bg-sage-700 text-sm font-semibold text-cream-50 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:bg-sage-800 disabled:translate-y-0 disabled:opacity-60"
      >
        {state.loading ? "Проверяем…" : "Войти"}
      </button>
    </form>
  );
}
