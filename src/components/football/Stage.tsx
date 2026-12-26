"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { addedTime, B, BENCH, countdown, dirTo, EV, FIELD, FORM_NAMES, FULL, goalsOf, minute, P, personAt, PHASE, PL, READY, setFormation, SIZE, subsLeft, substitute, T, attacks, type Config } from "@/lib/football/engine";
import { statsOf } from "@/lib/football/log";
import { short, type Player } from "@/lib/football/squad";
import { kits, team } from "@/lib/football/teams";
import { Scene } from "./scene";
import { Sound } from "./sound";

export interface Driver { state: Float64Array; before: Float64Array; /** Advances one step. False means it is waiting. */ play(input: number): boolean }
export interface Speed { fps: number; ratio: number; waited: number }
export const code = (id: string) => { const w = team(id)!.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ]/g, "").toUpperCase().split(" ").filter((x) => !/^(FC|SV|1|DE|OF|AND)$/.test(x)); return w.length > 1 && w[0].length > 2 ? w[0][0] + w[w.length - 1].slice(0, 2) : w.length > 1 ? (w[0] + w[1]).slice(0, 3) : w[0].slice(0, 3); };
const ATTACK = { pass: "Pass", through: "Through", lob: "Long", shot: "Shoot" }, DEFEND = { pass: "Switch", through: "Help", lob: "Slide", shot: "Tackle" };
type Btn = keyof typeof ATTACK;
const KEYS: Record<string, number> = { KeyK: B.pass, KeyJ: B.through, KeyI: B.lob, KeyL: B.shot, ShiftLeft: B.sprint, ShiftRight: B.sprint, Space: B.sprint };
const saved = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* not kept on this phone */ } };
export function Stage({ driver, cfg, seat, teams, lines, names, children, onFull, paused, canPause, setPaused, hold, speed }: {
  driver: React.RefObject<Driver | null>; cfg: Config; seat: 0 | 1; teams: [string, string]; /** Each team's eleven, then its substitutes. */ lines: [Player[], Player[]]; names?: [string, string]; children?: ReactNode; onFull: () => void; paused: boolean; canPause: boolean; setPaused: (p: boolean) => void; hold?: string; speed?: React.RefObject<Speed>;
}) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), radar = useRef<HTMLCanvasElement>(null), stick = useRef<HTMLDivElement>(null), nub = useRef<HTMLDivElement>(null), meter = useRef<HTMLElement>(null), clock = useRef<HTMLSpanElement>(null);
  const down = useRef(0), move = useRef(0), orders = useRef<number[]>([]), stop = useRef(paused), full = useRef(onFull); stop.current = paused; full.current = onFull;
  const [ui, setUi] = useState({ a: 0, b: 0, phase: 1 as number, side: 0, defend: false, me: 0, you: 0, half: 0, pens: [0, 0, 0, 0], count: 0, tip: "", who: "" }), [banner, setBanner] = useState<{ big: string; small?: string } | null>(null), [sound] = useState(() => new Sound()), [muted, setMuted] = useState(false), [failed, setFailed] = useState(false), [bench, setBench] = useState(false), [waiting, setWaiting] = useState(false), [replay, setReplay] = useState(false);
  const [all, setAll] = useState(false), [coach, setCoach] = useState(true), benchOpen = useRef(false); benchOpen.current = bench;
  const kit = kits(teams[0], teams[1]), person = (id: number) => lines[id < 100 ? 0 : 1][id % 100]?.name ?? "", at = (i: number) => (driver.current ? person(personAt(driver.current.state, i)) : "");
  useEffect(() => { setAll(saved("sitta-buttons") === "all"); setCoach(Number(saved("sitta-football") ?? 0) < 4); }, []);
  useEffect(() => {
    let scene: Scene; try { scene = new Scene(cv.current!, { kits: kit, seat, numbers: [lines[0].map((p, i) => p.n ?? i + 1), lines[1].map((p, i) => p.n ?? i + 1)] }); } catch (e) { console.error(e); setFailed(true); return; }
    const el = box.current!; let turned = false;
    const fit = () => { const w = innerWidth, h = innerHeight; turned = h > w * 1.05; el.classList.toggle("turned", turned); const [x, y] = turned ? [h, w] : [w, h]; el.classList.toggle("tight", x < 720); el.style.width = `${x}px`; el.style.height = `${y}px`; scene.size(x, y); }; fit(); addEventListener("resize", fit);
    /* Touch: the left side is the stick, wherever the thumb lands. */
    let origin = { x: 0, y: 0 }; const local = (e: PointerEvent) => (turned ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY });
    let thumb = -1;
    const start = (e: PointerEvent) => { if ((e.target as Element).closest("button,a,.over,select")) return; const p = local(e); if (p.x > el.clientWidth * 0.5 || thumb >= 0) return; thumb = e.pointerId; origin = p; const s = stick.current!; s.style.left = `${p.x}px`; s.style.top = `${p.y}px`; s.style.right = s.style.bottom = "auto"; s.classList.add("on"); drag(e); };
    const drag = (e: PointerEvent) => {
      if (e.pointerId !== thumb) return; const p = local(e); let dx = p.x - origin.x, dy = p.y - origin.y; const l = Math.sqrt(dx * dx + dy * dy), R = 50;
      // The stick follows a thumb that slides away, so turning back always works at once.
      if (l > R * 1.25) { origin = { x: p.x - (dx / l) * R * 1.25, y: p.y - (dy / l) * R * 1.25 }; dx = p.x - origin.x; dy = p.y - origin.y; const s = stick.current!; s.style.left = `${origin.x}px`; s.style.top = `${origin.y}px`; }
      const k = l > R ? R / l : 1; move.current = l < 9 ? 0 : dirTo(dx, dy); nub.current!.style.transform = `translate(${dx * Math.min(1, k * 1.2)}px,${dy * Math.min(1, k * 1.2)}px)`;
    };
    const lift = (e: PointerEvent) => { if (e.pointerId !== thumb) return; thumb = -1; move.current = 0; const s = stick.current!; s.classList.remove("on"); s.removeAttribute("style"); nub.current!.style.transform = ""; };
    const wake = () => { sound.start(); }; el.addEventListener("pointerdown", start); addEventListener("pointermove", drag); addEventListener("pointerup", lift); addEventListener("pointercancel", lift); addEventListener("pointerdown", wake); addEventListener("keydown", wake);
    const keys = new Set<string>(), kd = (e: KeyboardEvent) => { if (KEYS[e.code] || e.code.startsWith("Arrow")) e.preventDefault(); if (e.code === "Escape" && canPause) setPaused(!stop.current); keys.add(e.code); }, ku = (e: KeyboardEvent) => keys.delete(e.code), blur = () => { keys.clear(); down.current = 0; }; addEventListener("keydown", kd); addEventListener("keyup", ku); addEventListener("blur", blur);
    const input = () => {
      let i = down.current, x = 0, y = 0; for (const k in KEYS) if (keys.has(k)) i |= KEYS[k];
      if (keys.has("ArrowLeft") || keys.has("KeyA")) x--; if (keys.has("ArrowRight") || keys.has("KeyD")) x++; if (keys.has("ArrowUp") || keys.has("KeyW")) y--; if (keys.has("ArrowDown") || keys.has("KeyS")) y++;
      let d = x || y ? dirTo(x, y) : move.current;
      const pad = navigator.getGamepads?.()[0]; if (pad) { const [gx, gy] = pad.axes, on = (n: number) => pad.buttons[n]?.pressed; if (gx * gx + gy * gy > 0.12) d = dirTo(gx, gy); if (on(12)) d = 13; if (on(13)) d = 5; if (on(14)) d = 9; if (on(15)) d = 1; i |= (on(0) ? B.pass : 0) | (on(1) ? B.lob : 0) | (on(2) ? B.shot : 0) | (on(3) ? B.through : 0) | (on(5) || on(7) ? B.sprint : 0); }
      // The shoot-out is seen from behind the taker, so left and right on the stick are the sides of the goal.
      if (d && driver.current?.state[T.phase] === PHASE.shootout) d = ((d + 3) % 16) + 1;
      return i | d;
    };
    let raf = 0, last = performance.now(), acc = 0, seen = -1, uiKey = "", ended = false, bannerEnd = 0, halfSeen = -1, wasHalf = false, ticked = 0, tried = 0, stalled = 0, replayAt = -1, goalTick = -1, lastTip = ""; const ctx = radar.current!.getContext("2d")!;
    /* The last seconds of play, kept for goal replays. */
    const ROLL = 270, reel = Array.from({ length: ROLL }, () => new Float64Array(SIZE)), shirts = new Map<number, string>(); let reels = 0;
    const say = (big: string, small?: string, ms = 2200) => { setBanner({ big, small }); bannerEnd = performance.now() + ms; };
    const events = (s: Float64Array) => {
      const id = s[T.eventTick] * 100 + s[T.event]; if (id === seen || s[T.eventTick] < seen / 100 - 40) return; seen = id;
      const e = s[T.event], by = s[T.eventBy], t = by < 11 ? 0 : 1, mine = t === seat;
      if (e === EV.kick) sound.kick(false); else if (e === EV.shot) { sound.kick(true); sound.excite(1); }
      else if (e === EV.goal && s[T.phase] === PHASE.goal) { const g = goalsOf(s).at(-1)!; say("Goal!", `${person(g.by)}${(g.by < 100 ? 0 : 1) !== g.team ? " (own goal)" : ""} ${g.minute}'`, 3200); sound.roar(); goalTick = s[T.tick]; if (g.team === seat) navigator.vibrate?.([60, 50, 120]); }
      else if (e === EV.goal) { say("Scored"); sound.roar(); } else if (e === EV.save) { say("Saved", at(by), 1100); sound.excite(1); } else if (e === EV.post) say(s[T.phase] === PHASE.shootout ? "Missed" : "Off the woodwork", undefined, 1200);
      else if (e === EV.foul) { say("Foul", undefined, 1200); sound.whistle(); } else if (e === EV.advantage) say("Play on", undefined, 900); else if (e === EV.yellow) { say("Yellow card", at(by)); sound.whistle(); } else if (e === EV.red) { say("Red card", at(by)); sound.whistle(); } else if (e === EV.offside) { say("Offside", undefined, 1300); sound.whistle(); }
      else if (e === EV.penalty) { say("Penalty", mine ? "Aim, hold Shoot, let go" : "Point the stick to dive", 2400); sound.whistle(); } else if (e === EV.corner) say("Corner", undefined, 900); else if (e === EV.goalKick) say("Goal kick", undefined, 800);
      else if (e === EV.slow) { say("Too slow", s[T.phase] === PHASE.corner ? "Corner to the other team" : "The throw-in changes hands", 1900); sound.whistle(); }
      else if (e === EV.sub) { say("Substitution", `${at(by)} on, ${shirts.get(by) ?? ""} off`, 2400); if (mine) navigator.vibrate?.(30); }
      else if (e === EV.half) { say(s[T.half] === 0 ? "Half time" : s[T.half] === 1 ? "Extra time" : "Change ends", `${s[T.score]} - ${s[T.score + 1]}`, 1800); sound.whistle(2); } else if (e === EV.whistle) { say("Penalties", "Aim left or right, hold Shoot and let go. To save, point the stick.", 3400); sound.whistle(); } else if (e === EV.full) sound.whistle(3);
      else if (e === EV.tackle && mine) { navigator.vibrate?.(25); sound.kick(false); }
    };
    const mini = (s: Float64Array) => { const c = ctx, w = 150, h = 97, X = (x: number) => ((x + 52.5) / 105) * w, Y = (y: number) => ((y + 34) / 68) * h; c.clearRect(0, 0, w, h); c.fillStyle = "rgba(9,40,22,.55)"; c.fillRect(0, 0, w, h); c.strokeStyle = "rgba(255,255,255,.5)"; c.strokeRect(0.5, 0.5, w - 1, h - 1); c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke(); for (let i = 0; i < 22; i++) { const p = P(i); if (s[p + PL.off]) continue; const t = i < 11 ? 0 : 1; c.fillStyle = kit[t].shirt; c.beginPath(); c.arc(X(s[p]), Y(s[p + 1]), i === s[T.active + seat] ? 4.8 : 3.2, 0, 7); c.fill(); if (i === s[T.active + seat]) { c.strokeStyle = "#ffc72e"; c.lineWidth = 2; c.stroke(); c.lineWidth = 1; } } c.fillStyle = "#fff"; c.beginPath(); c.arc(X(s[T.bx]), Y(s[T.by]), 2.4, 0, 7); c.fill(); };
    /** One short hint about the button that matters right now. */
    const tipFor = (s: Float64Array, mineNow: boolean) => {
      const ph = s[T.phase], o = s[T.owner];
      if (ph >= PHASE.kickoff && ph <= PHASE.freeKick) return s[T.side] === seat && s[T.timer] > 24 ? "pass" : "";
      if (ph === PHASE.penalty || ph === PHASE.shootout) return s[T.side] === seat ? "shot" : "";
      if (ph !== PHASE.play) return ""; if (!mineNow) return "tackle";
      if (o < 0) return ""; const g = attacks(s, seat), d = Math.hypot(FIELD.x * g - s[T.bx], s[T.by]); return d < 24 ? "shot" : "pass";
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop); const dt = Math.min((now - last) / 1000, 0.25); last = now; const d = driver.current; if (!d || !clock.current || !meter.current) return; const s = d.state;
      const halfTime = s[T.phase] === PHASE.half; if (halfTime && halfSeen !== s[T.half]) { halfSeen = s[T.half]; setWaiting(false); setTimeout(() => { if (driver.current?.state[T.phase] === PHASE.half) setBench(true); }, 1500); } if (!halfTime && halfSeen === s[T.half]) halfSeen = -1;
      if (wasHalf && !halfTime) { setBench(false); setWaiting(false); } wasHalf = halfTime;
      // Against the computer the bench stops the clock. Online the match goes on.
      if (!stop.current && !(canPause && benchOpen.current)) {
        acc += dt; let n = 0;
        while (acc >= 1 / 30 && n++ < 8) { for (let i = 0; i < 22; i++) if (s[T.phase] !== PHASE.play) shirts.set(i, at(i)); acc -= 1 / 30; tried++; const cmd = orders.current[0]; if (!d.play(cmd ?? input())) { stalled++; acc = Math.min(acc, 1 / 30); break; } if (cmd !== undefined) orders.current.shift(); reel[reels++ % ROLL].set(d.state); }
        if (n >= 8) acc = 0;
      }
      events(s);
      const g = s[T.phase] === PHASE.goal ? s[T.timer] : 0;
      if (g > 95 && reels > 60 && goalTick >= 0) {
        // The goal again, from behind the net, a little slower.
        if (replayAt < 0) { replayAt = 0; setReplay(true); }
        replayAt += stop.current ? 0 : dt * 30 * 0.72; const first = Math.max(reels - ROLL + 2, reels - g - 58), i = Math.min(first + Math.floor(replayAt), reels - 2), f = (n: number) => reel[((n % ROLL) + ROLL) % ROLL]; scene.setView("replay"); scene.draw(f(i), f(i + 1), replayAt % 1, dt);
      } else { if (replayAt >= 0) { replayAt = -1; setReplay(false); } scene.setView(g > 40 ? "scorer" : "play"); scene.draw(d.before, s, Math.min(1, acc * 30), dt); }
      if (speed) speed.current = { fps: Math.round(scene.fps), ratio: +scene.ratio.toFixed(2), waited: +(stalled / Math.max(1, tried)).toFixed(3) };
      if (bannerEnd && now > bannerEnd) { bannerEnd = 0; setBanner(null); }
      if (s[T.tick] % 3 === 0) mini(s);
      const plus = addedTime(s, cfg); clock.current.textContent = s[T.half] === 4 ? "Pens" : `${minute(s, cfg)}'${plus ? ` +${plus}` : ""}`;
      const pow = s[T.charge + seat] / FULL; meter.current.style.width = `${pow * 100}%`; meter.current.parentElement!.style.opacity = pow > 0 ? "1" : "0";
      const o = s[T.owner], ph = s[T.phase], held = (o >= 0 ? o : s[T.last]), mineNow = ph !== PHASE.play ? s[T.side] === seat : held < 0 || (held < 11 ? 0 : 1) === seat, count = countdown(s); lastTip = tipFor(s, mineNow);
      if (count && count !== ticked && mineNow) sound.tick(); ticked = count;
      const next = { a: s[T.score], b: s[T.score + 1], phase: ph, side: s[T.side], defend: !mineNow, me: s[T.active + seat], you: s[T.active + 1 - seat], half: s[T.half], pens: [s[T.pens], s[T.pens + 1], s[T.pensIn], s[T.pensIn + 1]], count, tip: lastTip, who: `${personAt(s, s[T.active + seat])}` }, key = JSON.stringify(next);
      if (key !== uiKey) { uiKey = key; setUi(next); }
      if (s[T.tick] % 30 === 0) sound.excite(Math.max(0, (Math.abs(s[T.bx]) - 22) / 34));
      if (ph === PHASE.full && !ended) { ended = true; keep("sitta-football", String(Number(saved("sitta-football") ?? 0) + 1)); setTimeout(() => full.current(), 700); }
    };
    raf = requestAnimationFrame(loop); (window as any).__match = driver;
    const hide = () => { if (document.hidden && canPause) setPaused(true); if (document.hidden) { sound.excite(0); down.current = 0; } }; document.addEventListener("visibilitychange", hide);
    document.documentElement.classList.add("playing");
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", fit); el.removeEventListener("pointerdown", start); removeEventListener("pointermove", drag); removeEventListener("pointerup", lift); removeEventListener("pointercancel", lift); removeEventListener("pointerdown", wake); removeEventListener("keydown", wake); removeEventListener("keydown", kd); removeEventListener("keyup", ku); removeEventListener("blur", blur); document.removeEventListener("visibilitychange", hide); document.documentElement.classList.remove("playing"); sound.close(); scene.dispose(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const press = (bit: number) => { const off = (e: React.PointerEvent<HTMLButtonElement>) => { down.current &= ~bit; e.currentTarget.classList.remove("held"); }; return { onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => { e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not needed */ } down.current |= bit; e.currentTarget.classList.add("held"); }, onPointerUp: off, onPointerCancel: off, onLostPointerCapture: off, onContextMenu: (e: React.MouseEvent) => e.preventDefault() }; };
  const defending = ui.defend && ui.phase === PHASE.play, label = defending ? DEFEND : ATTACK, buttons = (all ? ["through", "lob", "pass", "shot"] : ["lob", "pass", "shot"]) as Btn[];
  const glow = (k: Btn) => coach && ((k === "shot" && (ui.tip === "shot" || ui.tip === "tackle")) || (k === "pass" && ui.tip === "pass"));
  const TIPS: Record<string, string> = { pass: "Aim and tap Pass", shot: "Hold Shoot, then let go", tackle: "Hold Tackle to win the ball" };
  if (failed) return <div className="panel narrow"><h1>This phone cannot show the match</h1><p>3D graphics are off in this browser. Try Chrome, or update the browser.</p></div>;
  const tip = coach && ui.tip ? TIPS[ui.tip] : "", half = ui.phase === PHASE.half;
  return (
    <div className="stage" ref={box} data-covered={children || bench ? "" : undefined} data-replay={replay ? "" : undefined}>
      <canvas ref={cv} />
      <div className="scorebar" aria-live="off"><span className="bar" style={{ background: kit[0].shirt }} /><b>{code(teams[0])}</b><strong>{ui.a} - {ui.b}</strong><b>{code(teams[1])}</b><span className="bar" style={{ background: kit[1].shirt }} /><span className="time" ref={clock} />{ui.half === 4 && <span className="time">{ui.pens[2]} - {ui.pens[3]}</span>}</div>
      <div className="corner-btns"><button onClick={() => setBench(true)}>Team</button>{canPause && <button onClick={() => setPaused(true)}>Pause</button>}<button aria-label={muted ? "Sound on" : "Sound off"} onClick={() => { sound.start(); sound.mute(!muted); setMuted(!muted); }}>{muted ? "Sound on" : "Mute"}</button></div>
      <canvas className="radar" width="150" height="97" ref={radar} aria-hidden="true" />
      <div className="tag"><b>{lines[seat][Number(ui.who || 0) % 100]?.n} {short(at(ui.me))}</b><span className="power"><i ref={meter} /></span></div>
      <div className="stick" ref={stick}><div ref={nub} /></div>
      <div className={`pad ${defending ? "def" : ""}`}>{buttons.map((k) => <button key={k} className={`b-${k} ${glow(k) ? "glow" : ""}`} {...press(B[k])}>{label[k]}</button>)}<button className="b-sprint" {...press(B.sprint)}>Sprint</button></div>
      {ui.count > 0 && !paused && <div className={`count ${ui.defend ? "" : "mine"}`} role="timer"><b>{ui.count}</b>{!ui.defend && <span>Play the ball</span>}</div>}
      {tip && !banner && !paused && !bench && !children && !ui.count && <div className="tip">{tip}</div>}
      {replay && <div className="replay">Replay</div>}
      {banner && !paused && !bench && <div className="call" role="status"><b>{banner.big}</b>{banner.small && <span>{banner.small}</span>}</div>}
      {hold && <div className="call"><b>{hold}</b></div>}
      {bench && !children && driver.current && <div className="over bench-over"><TeamSheet s={driver.current.state} seat={seat} squad={lines[seat]} teams={teams} lines={lines} half={half} online={!canPause} ready={waiting} send={(v) => orders.current.push(v)} close={() => { if (half) { orders.current.push(READY); setWaiting(true); if (canPause) setBench(false); } else setBench(false); }} all={all} setAll={(v) => { setAll(v); keep("sitta-buttons", v ? "all" : "simple"); }} coach={coach} setCoach={(v) => { setCoach(v); keep("sitta-football", v ? "0" : "9"); }} /></div>}
      {children && <div className="over">{children}</div>}
    </div>
  );
}
/** Substitutions, formation and settings. Opens by itself at half time. */
function TeamSheet({ s, seat, squad, teams, lines, half, online, ready, send, close, all, setAll, coach, setCoach }: { s: Float64Array; seat: 0 | 1; squad: Player[]; teams: [string, string]; lines: [Player[], Player[]]; half: boolean; online: boolean; ready: boolean; send: (v: number) => void; close: () => void; all: boolean; setAll: (v: boolean) => void; coach: boolean; setCoach: (v: boolean) => void }) {
  const [out, setOut] = useState<number | null>(null), [plan, setPlan] = useState<Record<number, number>>({}), [form, setForm] = useState(s[T.form + seat]), left = subsLeft(s, seat), made = Object.keys(plan).length, can = left.subs - made > 0 && (left.windows > 0 || half);
  const [, again] = useState(0); useEffect(() => { const t = setInterval(() => again((n) => n + 1), 500); return () => clearInterval(t); }, []);
  const bench = squad.slice(11, 11 + BENCH).map((p, i) => ({ p, i })).filter(({ i }) => !(s[T.benchUsed + seat] & (1 << i)) && !Object.values(plan).includes(i));
  const done = () => { for (const [o, i] of Object.entries(plan)) send(substitute(Number(o), i)); setPlan({}); close(); };
  return <div className="sheet">
    <div className="sheet-head"><h1>{half ? (s[T.half] === 0 ? "Half time" : s[T.half] === 1 ? "Extra time" : "Change ends") : "Your team"}</h1><button className="btn red" disabled={ready} onClick={done}>{ready ? "Waiting for the other player" : made ? `Make ${made} ${made === 1 ? "change" : "changes"}` : half ? (s[T.half] === 0 ? "Start second half" : "Carry on") : "Back to the match"}</button></div>
    {online && !half && <p>The match is still going on.</p>}
    <div className="sheet-cols"><section>
      <p>{!can && !made ? "No substitutions left." : out === null ? `Tap a player to take him off. ${left.subs - made} left, in ${left.windows} ${left.windows === 1 ? "stoppage" : "stoppages"}${half ? ". Half time does not use one" : ""}.` : `Who comes on for ${short(squad[s[P(seat * 11 + out) + PL.who]]?.name ?? "")}?`}</p>
      {out === null ? <ul className="men">{Array.from({ length: 11 }, (_, k) => { const p = P(seat * 11 + k), m = squad[s[p + PL.who]], on = plan[k] !== undefined ? squad[11 + plan[k]] : null, fit = Math.round(s[p + PL.fit] * 100); return <li key={k}><button disabled={!!s[p + PL.off] || (!can && !on)} onClick={() => (on ? setPlan(Object.fromEntries(Object.entries(plan).filter(([x]) => Number(x) !== k))) : setOut(k))}><small>{m?.pos}</small><span>{on ? <><s>{short(m?.name ?? "")}</s> {short(on.name)}</> : short(m?.name ?? "")}{s[p + PL.yellow] ? <i className="yel" aria-label="Yellow card" /> : null}{s[p + PL.off] ? <i className="yel rd" aria-label="Sent off" /> : null}</span><em className="fit"><i style={{ width: `${on ? 100 : fit}%`, background: fit < 55 && !on ? "#e2341d" : fit < 72 && !on ? "#ffc72e" : "#43c96b" }} /></em></button></li>; })}</ul>
        : <><ul className="men subs">{bench.map(({ p, i }) => <li key={i}><button onClick={() => { setPlan({ ...plan, [out]: i }); setOut(null); }}><small>{p.pos}</small><span>{p.n ? `${p.n} ` : ""}{short(p.name)}</span></button></li>)}</ul><button className="btn line small" onClick={() => setOut(null)}>Keep him on</button></>}</section>
      <section>{half ? <Summary s={s} teams={teams} lines={lines} /> : null}
        <p>Formation</p><div className="seg">{FORM_NAMES.map((f, n) => <button key={f} aria-pressed={form === n} onClick={() => { setForm(n); send(setFormation(n)); }}>{f}</button>)}</div>
        <p>Buttons</p><div className="seg"><button aria-pressed={!all} onClick={() => setAll(false)}>Simple</button><button aria-pressed={all} onClick={() => setAll(true)}>With Through and Help</button></div>
        <p>Hints</p><div className="seg"><button aria-pressed={coach} onClick={() => setCoach(true)}>On</button><button aria-pressed={!coach} onClick={() => setCoach(false)}>Off</button></div></section></div>
  </div>;
}
export function Summary({ s, teams, lines, result }: { s?: Float64Array; teams: [string, string]; lines: [Player[], Player[]]; result?: { home: number; away: number; pens: [number, number] | null; goals: { by: number; minute: number; team: number }[]; stats: any } | null }) {
  const st = result ? result.stats : s ? statsOf(s) : null, goals = result ? result.goals : s ? goalsOf(s) : [], a = result ? result.home : s![T.score], b = result ? result.away : s![T.score + 1], pens = result ? result.pens : s && s[T.pens] + s[T.pens + 1] ? [s[T.pensIn], s[T.pensIn + 1]] : null;
  // Matches from before substitutions counted players from 0 to 21.
  const old = lines[0].length === 11, side = (by: number) => (old ? (by < 11 ? 0 : 1) : by < 100 ? 0 : 1), name = (by: number) => lines[side(by)][old ? by % 11 : by % 100]?.name ?? "";
  const list = (t: number) => goals.filter((g) => g.team === t).map((g, i) => <li key={i}>{short(name(g.by))}{side(g.by) !== t ? " (og)" : ""} {g.minute}&apos;</li>);
  return <div className="summary"><div className="final"><span>{team(teams[0])!.name}</span><strong>{a} - {b}</strong><span>{team(teams[1])!.name}</span></div>{pens && <p>Penalties {pens[0]} - {pens[1]}</p>}<div className="scorers"><ul>{list(0)}</ul><ul>{list(1)}</ul></div>
    {st && <table><tbody>{([["Possession", st.possession.map((x: number) => `${x}%`)], ["Shots", st.shots], ["On target", st.onTarget], ["Corners", st.corners], ["Fouls", st.fouls]] as const).map(([n, v]) => <tr key={n}><td>{v[0]}</td><th>{n}</th><td>{v[1]}</td></tr>)}</tbody></table>}</div>;
}
export const Controls = () => <details className="how"><summary>How to play</summary><div className="prose"><p><b>Move:</b> put your left thumb anywhere on the left side and push.</p><p><b>With the ball:</b> tap Pass to give it to the man you point at. Hold Shoot, then let go. The longer you hold, the harder it goes. Long sends it high. Pass while sprinting plays it ahead of a runner.</p><p><b>Without the ball:</b> hold Tackle and your nearest man chases and wins it. Slide is a bigger risk. Switch changes player.</p><p><b>Penalties:</b> point at a corner of the goal, hold Shoot and let go. To save one, point the stick where you want to dive.</p><p><b>Team:</b> make substitutions and change formation at any time. They happen when the ball next goes out.</p><p>Keyboard: arrows, K pass, L shoot, I long, J through, Space sprint. Game controllers work too.</p></div></details>;
