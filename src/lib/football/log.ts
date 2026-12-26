/** Input logs, run-length encoded as "input*count" in base 36, and a full replay from them. */
import { COMMAND, MAX_INPUT, newMatch, PHASE, step, T, goalsOf, result, type Config } from "./engine";
export function pack(a: ArrayLike<number>, to = a.length, from = 0): string {
  const out: string[] = [];
  for (let i = from; i < to;) { let j = i + 1; while (j < to && a[j] === a[i]) j++; out.push(j - i > 1 ? `${a[i].toString(36)}*${(j - i).toString(36)}` : a[i].toString(36)); i = j; }
  return out.join(",");
}
export function unpack(s: string, max = 60000): number[] {
  const out: number[] = [];
  if (!s) return out;
  for (const part of s.split(",")) { const [v, n] = part.split("*"), x = parseInt(v, 36), c = n ? parseInt(n, 36) : 1; if (!(x >= 0 && x < MAX_INPUT) || (x < COMMAND && (x & 31) > 16) || !(c > 0) || out.length + c > max) throw new Error("bad log"); for (let i = 0; i < c; i++) out.push(x); }
  return out;
}
export const configOf = (g: { half: number; knockout: boolean; home_form: string; away_form: string; home_line?: unknown[] | null; away_line?: unknown[] | null }): Config => ({ half: g.half * 60 * 30, knockout: g.knockout, forms: [g.home_form, g.away_form], bench: [Math.max(0, (g.home_line?.length ?? 11) - 11), Math.max(0, (g.away_line?.length ?? 11) - 11)] });
export const statsOf = (s: Float64Array) => { const p = s[T.poss] + s[T.poss + 1] || 1, two = (k: number): [number, number] => [s[k], s[k + 1]], h = Math.round((s[T.poss] / p) * 100); return { shots: two(T.shots), onTarget: two(T.onTarget), corners: two(T.corners), fouls: two(T.fouls), possession: [h, 100 - h] as [number, number] }; };
/** Plays a finished match again from its inputs. Returns null if the inputs do not reach full time. */
export function replay(seed: number, cfg: Config, a: number[], b: number[]) {
  const s = newMatch(seed, cfg), n = Math.min(a.length, b.length);
  for (let i = 0; i < n && s[T.phase] !== PHASE.full; i++) step(s, cfg, a[i], b[i]);
  return s[T.phase] === PHASE.full ? { ...result(s), goals: goalsOf(s), stats: statsOf(s) } : null;
}
