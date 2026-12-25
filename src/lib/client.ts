"use client";
export class ApiError extends Error { constructor(message: string, public status: number, public code?: string) { super(message); } }
export async function call<T = any>(path: string, method: "GET" | "POST" | "DELETE" = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000), cache: "no-store" });
  } catch { throw new ApiError("No connection. Check your network and try again.", 0); }
  const data = await res.json().catch(() => ({ error: "The server sent an unreadable reply. Try again." }));
  if (!res.ok) throw new ApiError(data.error ?? "Something went wrong. Try again.", res.status, data.code);
  return data;
}
export const num = (n: number) => n.toLocaleString("en-GB");
export const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${num(Math.abs(n))}`;
export const when = (d: string | Date) => new Date(d).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const safeNext = (n: string | null) => (n && /^\/(?![/\\])/.test(n) ? n : "/play");
export const MODES = { quick: { name: "Quick", about: "2 tokens, about 5 minutes" }, classic: { name: "Classic", about: "4 tokens, about 15 minutes" } } as const;
