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
/** An amount with its unit. Test money always says so. */
export const money = (n: number, cur: string = "points") => (cur === "points" ? `${num(n)} coins` : `${cur === "TEST" ? "Training SSP" : "SSP"} ${n < 0 ? "−" : ""}${num(Math.abs(n))}`);
export const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${num(Math.abs(n))}`;
export const when = (d: string | Date) => new Date(d).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const safeNext = (n: string | null) => (n && /^\/(?![/\\])/.test(n) ? n : "/");
export const MODES = { classic: { name: "Full", about: "4 tokens, all in base" }, quick: { name: "Quick", about: "2 tokens, one already out" } } as const;
const DOMINO_MODES = { classic: { name: "Full", about: "First to 100 points" }, quick: { name: "Quick", about: "First to 50 points" } } as const;
export const modesOf = (game: string) => (game === "dominoes" ? DOMINO_MODES : MODES);
export const modeOf = (game: string, mode: "quick" | "classic") => modesOf(game)[mode];
/** "in 5 min", "tomorrow 19:00" and so on. */
export function startsIn(d: string | Date) {
  const at = new Date(d), mins = Math.ceil((+at - Date.now()) / 60000);
  if (mins <= 0) return "Now";
  if (mins < 60) return `In ${mins} min`;
  const time = at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }), day = (x: Date) => x.toDateString(), next = new Date(); next.setDate(next.getDate() + 1);
  return day(at) === day(new Date()) ? `Today ${time}` : day(at) === day(next) ? `Tomorrow ${time}` : when(at);
}
