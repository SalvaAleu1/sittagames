/** A competition against the computer: your matches are played, the others are worked out. */
import { COMPETITIONS, type Kind } from "./teams";
export type Score = [number, number];
export interface Fixture { home: string; away: string; score?: Score; pens?: Score }
export interface Campaign {
  comp: string; kind: Kind; team: string; seed: number; level: 0 | 1 | 2; half: number;
  /** Rounds played before any knockout, then the knockout rounds as they are drawn. */
  rounds: Fixture[][]; groups: string[][]; ko: Fixture[][]; champion: string | null;
}
const rng = (seed: number) => { let x = seed | 0 || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; };
function roundRobin(teams: string[]): Fixture[][] {
  const t = [...teams], n = t.length, out: Fixture[][] = [];
  for (let r = 0; r < n - 1; r++) { out.push(Array.from({ length: n / 2 }, (_, i) => { const a = t[i], b = t[n - 1 - i]; return (r + i) % 2 ? { home: b, away: a } : { home: a, away: b }; })); t.splice(1, 0, t.pop()!); }
  return out;
}
export function start(comp: string, team: string, level: 0 | 1 | 2, half: number, twice: boolean, seed: number): Campaign {
  const c = COMPETITIONS.find((x) => x.id === comp)!, r = rng(seed), teams = [...c.teams];
  if (c.kind !== "world") for (let i = teams.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [teams[i], teams[j]] = [teams[j], teams[i]]; }
  const groups = c.kind === "world" ? Array.from({ length: 12 }, (_, i) => teams.slice(i * 4, i * 4 + 4)) : [teams];
  let rounds: Fixture[][];
  if (c.kind === "world") { const g = groups.map(roundRobin); rounds = [0, 1, 2].map((k) => g.flatMap((x) => x[k])); }
  else rounds = roundRobin(teams);
  if (c.kind === "champions") rounds = rounds.slice(0, 8);
  if (c.kind === "league" && twice) rounds = [...rounds, ...rounds.map((x) => x.map((f) => ({ home: f.away, away: f.home })))];
  return { comp, kind: c.kind, team, seed, level, half, rounds, groups, ko: [], champion: null };
}
const roundsOf = (c: Campaign) => [...c.rounds, ...c.ko];
/** Your next match, or null when you are out or it is over. */
export function nextFixture(c: Campaign): { fixture: Fixture; round: number; knockout: boolean } | null {
  const all = roundsOf(c);
  for (let i = 0; i < all.length; i++) if (all[i].some((f) => !f.score)) { const fixture = all[i].find((f) => f.home === c.team || f.away === c.team); return fixture && !fixture.score ? { fixture, round: i, knockout: i >= c.rounds.length } : null; }
  return null;
}
export interface Row { team: string; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number }
export function table(c: Campaign, group = 0): Row[] {
  const rows = new Map(c.groups[group].map((team) => [team, { team, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }]));
  for (const f of c.rounds.flat()) if (f.score && rows.has(f.home)) for (const [t, x, y] of [[f.home, 0, 1], [f.away, 1, 0]] as const) { const r = rows.get(t)!, a = f.score[x], b = f.score[y]; r.p++; r.gf += a; r.ga += b; if (a > b) { r.w++; r.pts += 3; } else if (a === b) { r.d++; r.pts++; } else r.l++; }
  return [...rows.values()].sort((a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || (a.team < b.team ? -1 : 1));
}
export const winnerOf = (f: Fixture) => (!f.score ? null : f.score[0] > f.score[1] ? f.home : f.score[1] > f.score[0] ? f.away : f.pens ? (f.pens[0] > f.pens[1] ? f.home : f.away) : null);
export const roundName = (n: number) => (n === 1 ? "Final" : n === 2 ? "Semi-finals" : n === 4 ? "Quarter-finals" : `Last ${n * 2}`);
/** Stores your result, works out the rest of the round and draws the next one. */
export function record(prev: Campaign, score: Score, pens?: Score): Campaign {
  const c: Campaign = structuredClone(prev), next = nextFixture(c);
  if (!next) throw new Error("nothing to play");
  if (next.knockout && score[0] === score[1] && (!pens || pens[0] === pens[1])) throw new Error("needs a winner");
  next.fixture.score = score; if (next.knockout && score[0] === score[1]) next.fixture.pens = pens;
  for (;;) {
    const all = roundsOf(c), i = all.findIndex((r) => r.some((f) => !f.score));
    if (i >= 0) {
      const mine = all[i].find((f) => f.home === c.team || f.away === c.team);
      if (mine && !mine.score) return c;
      const r = rng(c.seed + i * 7919 + 13), goals = (x: number) => { let n = 0, p = Math.exp(-x), s = p; const u = r(); while (u > s && n < 7) { n++; p *= x / n; s += p; } return n; };
      for (const f of all[i]) if (!f.score) { f.score = [goals(1.5), goals(1.2)]; if (i >= c.rounds.length && f.score[0] === f.score[1]) f.pens = r() < 0.5 ? [4, 3] : [3, 4]; }
      continue;
    }
    // The round is complete.
    if (c.kind === "league") { c.champion = table(c)[0].team; return c; }
    let teams: string[];
    if (c.ko.length) { teams = c.ko[c.ko.length - 1].map((f) => winnerOf(f)!); if (teams.length === 1) { c.champion = teams[0]; return c; } c.ko.push(Array.from({ length: teams.length / 2 }, (_, k) => ({ home: teams[k * 2], away: teams[k * 2 + 1] }))); continue; }
    if (c.kind === "champions") teams = table(c).slice(0, 16).map((x) => x.team);
    else {
      const t = c.groups.map((_, g) => table(c, g)), by = (a: Row, b: Row) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf;
      teams = [t.map((x) => x[0]).sort(by), t.map((x) => x[1]).sort(by), t.map((x) => x[2]).sort(by).slice(0, 8)].flat().map((x) => x.team);
    }
    let o = [0]; while (o.length < teams.length) { const n = o.length * 2; o = o.flatMap((s) => [s, n - 1 - s]); }
    c.ko.push(Array.from({ length: teams.length / 2 }, (_, k) => ({ home: teams[o[k * 2]], away: teams[o[k * 2 + 1]] })));
  }
}
