/** Squads: reading them from a Wikipedia article, and choosing eleven players. */
export type Pos = "GK" | "DF" | "MF" | "FW";
export interface Player { n: number | null; name: string; pos: Pos }
/** Pulls out every {{template}} that starts at the top level, with its depth-aware parameters. */
function templates(text: string): { name: string; args: string[]; at: number; end: number }[] {
  const out = [];
  for (let i = text.indexOf("{{"); i >= 0; i = text.indexOf("{{", i)) {
    let d = 0, j = i, link = 0, start = i + 2; const parts: string[] = [];
    for (; j < text.length; j++) {
      const two = text.slice(j, j + 2);
      if (two === "{{") { d++; j++; } else if (two === "}}") { d--; j++; if (!d) { parts.push(text.slice(start, j - 1)); j++; break; } }
      else if (two === "[[") { link++; j++; } else if (two === "]]") { link--; j++; }
      else if (text[j] === "|" && d === 1 && link <= 0) { parts.push(text.slice(start, j)); start = j + 1; }
    }
    if (d) { i += 2; continue; }
    out.push({ name: parts[0].trim().toLowerCase().replace(/_/g, " "), args: parts.slice(1), at: i, end: j });
    i = j;
  }
  return out;
}
const plain = (s: string) => s.replace(/<ref[^>]*\/>/gi, "").replace(/<ref[\s\S]*?<\/ref>/gi, "").replace(/<!--[\s\S]*?-->/g, "")
  .replace(/\{\{\s*sortname\s*\|([^|}]*)\|([^|}]*)[^}]*\}\}/gi, "$1 $2").replace(/\{\{\s*(?:nowrap|nobr|lang\|\w+)\s*\|([^}]*)\}\}/gi, "$1").replace(/\{\{[^{}]*\}\}/g, "")
  .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1").replace(/\[\[([^\]]*)\]\]/g, "$1").replace(/\[https?:\S+\s+([^\]]*)\]/g, "$1").replace(/\s*\([^)]*\)/g, "").replace(/'{2,}/g, "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const PLAYER = /^(fs player|football squad player|fs player2|football squad player2|nat fs player|nat fs g player|nat fs player no caps|national football squad player.*|fs2 player)$/;
/** The current senior squad in an article, or null when it cannot be read with confidence. */
export function parseSquad(text: string): Player[] | null {
  text = text.replace(/<!--[\s\S]*?-->/g, "");
  const heads = [...text.matchAll(/^(=+)\s*(.+?)\s*\1\s*$/gm)].map((m) => ({ level: m[1].length, name: plain(m[2]).toLowerCase(), at: m.index! + m[0].length }));
  const wanted = heads.filter((h) => /current squad|first[- ]team squad|current roster|current players|first[- ]team players|^(men's )?squad$|^first team$|^players$|senior squad|playing squad/.test(h.name) && !/former|women|reserve|academy|youth|under/.test(h.name));
  const starts = [...wanted.map((h) => h.at), 0];
  for (const at of starts) {
    const part = text.slice(at, at + 60000), found: Player[] = [];
    let last = -1;
    for (const t of templates(part)) {
      if (PLAYER.test(t.name)) {
        const get = (k: string) => { const a = t.args.find((x) => new RegExp(`^\\s*${k}\\s*=`, "i").test(x)); return a === undefined ? "" : plain(a.slice(a.indexOf("=") + 1)); };
        const name = get("name"), pos = get("pos").toUpperCase().slice(0, 2), no = parseInt(get("no"), 10);
        if (name && ["GK", "DF", "MF", "FW"].includes(pos)) found.push({ n: Number.isFinite(no) && no > 0 && no < 100 ? no : null, name: name.slice(0, 40), pos: pos as Pos });
        last = t.end;
      } else if (/ end$|^(nat )?fs (g )?end$/.test(t.name) && found.length >= 11) break;
      // A heading or a "; On loan" line after a full list ends the squad.
      if (found.length >= 11 && last > 0 && /^(=+[^=]|;)/m.test(part.slice(last, t.at))) break;
    }
    const seen = new Set<string>(), list = found.filter((p) => !seen.has(p.name) && seen.add(p.name));
    if (list.length >= 14 && list.length <= 60 && list.some((p) => p.pos === "GK")) return list;
  }
  return null;
}
/** How many defenders, midfielders and forwards each formation has. */
export const SHAPE: Record<string, [number, number, number]> = { "4-3-3": [4, 3, 3], "4-4-2": [4, 4, 2], "3-5-2": [3, 5, 2], "5-3-2": [5, 3, 2] };
const LINE: Pos[] = ["GK", "DF", "MF", "FW"];
export const shapeOf = (form: string): Pos[] => { const [d, m, f] = SHAPE[form]; return [["GK", 1], ["DF", d], ["MF", m], ["FW", f]].flatMap(([p, n]) => Array(n as number).fill(p)); };
/** Eleven for a formation: lowest shirt numbers first in each position, borrowing from the nearest one if short. */
export function pickEleven(squad: Player[], form: string): Player[] {
  const left = [...squad].sort((a, b) => (a.n ?? 99) - (b.n ?? 99)), out: Player[] = [];
  for (const pos of shapeOf(form)) {
    const near = (p: Player) => Math.abs(LINE.indexOf(p.pos) - LINE.indexOf(pos)) + (p.pos === "GK" && pos !== "GK" ? 9 : 0);
    let k = 0; for (let i = 1; i < left.length; i++) if (near(left[i]) < near(left[k])) k = i;
    if (left.length) out.push(left.splice(k, 1)[0]);
  }
  return out;
}
export const short = (name: string) => { const w = name.split(" "); return w.length < 2 ? name : /^(van|von|de|da|di|dos|do|del|della|el|al|le|la|ter|ten|den|mac|san|bin|abu)$/i.test(w[w.length - 2]) && w.length > 2 ? w.slice(-2).join(" ") : /^(jr\.?|júnior|junior|filho|neto|ii|iii)$/i.test(w[w.length - 1]) ? w.slice(-2).join(" ") : w[w.length - 1]; };

/** The eleven followed by up to twelve substitutes, with every position covered. */
export function matchday(squad: Player[], eleven: Player[]): Player[] {
  const left = squad.filter((p) => !eleven.some((e) => e.name === p.name)).sort((a, b) => (a.n ?? 99) - (b.n ?? 99)), bench: Player[] = [];
  for (const [pos, n] of [["GK", 1], ["DF", 4], ["MF", 4], ["FW", 3]] as const) bench.push(...left.filter((p) => p.pos === pos).slice(0, n));
  for (const p of left) if (bench.length < 12 && p.pos !== "GK" && !bench.includes(p)) bench.push(p);
  return [...eleven, ...bench];
}
