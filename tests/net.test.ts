import { expect, it } from "vitest";
import { botInput } from "@/lib/football/bot";
import { digest, PHASE, T, type Config } from "@/lib/football/engine";
import { replay, unpack } from "@/lib/football/log";
import { Session } from "@/lib/football/net";
import { nextFixture, record, start, table } from "@/lib/football/campaign";
import { parseSquad, pickEleven, short } from "@/lib/football/squad";
import { COMPETITIONS } from "@/lib/football/teams";
const cfg: Config = { half: 900, knockout: true, forms: ["4-3-3", "4-4-2"] };
/** Two sessions joined by a slow, jittery line that loses some messages, with one player reloading half way. */
function online(delay: number, loss: number, reload: boolean) {
  let time = 0; const q: { at: number; to: number; text: string }[] = [], last = [0, 0];
  const link = (from: 0 | 1) => (text: string, reliable: boolean) => { if (!reliable && Math.random() < loss) return; let at = time + delay * (0.7 + Math.random() * 0.6); if (reliable) { at = Math.max(at, last[from]); last[from] = at; } q.push({ at, to: 1 - from, text }); };
  const s = [new Session(5, cfg, 0, link(0)), new Session(5, cfg, 1, link(1))]; s[0].hello(); s[1].hello();
  let steps = 0;
  while (!(s[0].done && s[1].done)) {
    if (++steps > 40000) throw new Error(`stuck ${s[0].tick} ${s[1].tick}`);
    time += 33.3;
    if (reload && steps === 700) { s[1] = new Session(5, cfg, 1, link(1)); s[1].hello(); }
    for (let i = 0; i < q.length; ) if (q[i].at <= time) { const m = q.splice(i, 1)[0]; s[m.to].receive(m.text, time); } else i++;
    for (const k of [0, 1] as const) if (!(k === 1 && steps % 97 === 0)) s[k].play(botInput(s[k].state, k, 1)); // seat 1 drops a frame now and then
  }
  return { s, steps };
}
it.each([[20, 0, false], [120, 0.05, false], [250, 0.15, true]])("keeps two phones in step with %d ms delay and %d loss", (d, l, r) => {
  const { s, steps } = online(d, l, r);
  expect(s.some((x) => x.desync)).toBe(false);
  expect(s[0].state[T.phase]).toBe(PHASE.full);
  expect(digest(s[0].state)).toBe(digest(s[1].state));
  expect(s[0].logs()).toEqual(s[1].logs());
  const [a, b] = s[0].logs(); expect(replay(5, cfg, unpack(a), unpack(b))).toMatchObject({ home: s[0].state[T.score], away: s[0].state[T.score + 1] });
  if (d < 200) expect(steps / s[0].state[T.tick]).toBeLessThan(1.1); // hardly ever stops to wait
});
it("runs every competition to a champion", () => {
  for (const c of COMPETITIONS) for (const twice of c.kind === "league" ? [false, true] : [false]) {
    let s = start(c.id, c.teams[3], 1, 2, twice, 77), n = 0;
    for (let f = nextFixture(s); f; f = nextFixture(s)) { const home = f.fixture.home === c.teams[3]; s = record(s, home ? [2, 0] : [0, 2]); if (++n > 60) throw new Error("endless"); }
    expect(s.champion).toBe(c.teams[3]);
    expect(n).toBe({ league: (c.teams.length - 1) * (twice ? 2 : 1), champions: 12, world: 8 }[c.kind]);
    if (c.kind === "league") expect(table(s).every((r) => r.p === n)).toBe(true);
    let o = start(c.id, c.teams[0], 1, 2, false, 5); for (let f = nextFixture(o); f; f = nextFixture(o)) o = record(o, f.fixture.home === c.teams[0] ? [0, 3] : [3, 0]);
    expect(o.champion).toBeTruthy(); expect(o.champion).not.toBe(c.teams[0]);
  }
});
it("reads squads and leaves out loans, youth and staff", () => {
  const row = (n: number, pos: string, name: string) => `{{Fs player|no=${n}|nat=ENG|pos=${pos}|name=${name}|other=[[Captain (association football)|captain]]}}`;
  const text = `==Players==\n===First-team squad===\n{{updated|3 September 2026}}<ref>{{cite web|url=x|title=y}}</ref>\n{{Fs start}}\n${row(1, "GK", "[[David Raya]]")}\n${Array.from({ length: 13 }, (_, i) => row(i + 2, ["DF", "MF", "FW"][i % 3], `[[Player ${i} (footballer, born 2000)|Player ${i}]]`)).join("\n")}\n{{Fs mid}}\n${row(41, "MF", "Theo Rice{{efn|note}}")}\n{{Fs end}}\n;Out on loan\n{{Fs start}}\n${row(22, "FW", "[[Gone Away]]")}\n{{Fs end}}\n===Academy===\n{{Fs start}}${row(60, "FW", "[[Kid]]")}{{Fs end}}`;
  const s = parseSquad(text)!;
  expect(s.length).toBe(15); expect(s[0]).toEqual({ n: 1, name: "David Raya", pos: "GK" }); expect(s.at(-1)!.name).toBe("Theo Rice"); expect(s[1].name).toBe("Player 0");
  const nat = parseSquad(`===Current squad===\nThe following\n{{nat fs g start}}\n${s.map((p) => `{{nat fs g player|no=${p.n}|pos=${p.pos}|name=[[${p.name}]]|age={{birth date and age|2000|1|1}}|caps=20|goals=0|club=[[PSV]]|clubnat=NED}}`).join("\n")}\n{{nat fs end}}\n===Recent call-ups===\n{{nat fs r start}}{{nat fs r player|no=|pos=GK|name=[[Old Man]]}}`)!;
  expect(nat).toEqual(s); expect(parseSquad("==History==\nNothing here")).toBeNull();
  const e = pickEleven(s, "4-4-2"); expect(e.length).toBe(11); expect(e[0].pos).toBe("GK"); expect(new Set(e.map((p) => p.name)).size).toBe(11);
  expect([short("Virgil van Dijk"), short("Vinícius Júnior"), short("Rodri"), short("Bukayo Saka")]).toEqual(["van Dijk", "Vinícius Júnior", "Rodri", "Saka"]);
});
