/**
 * Two-player play without waiting for the network. Each phone runs the match at once, guessing that the other player
 * keeps doing what they last did. When the real input arrives and differs, it goes back to that moment and replays.
 */
import { COMMAND, digest, newMatch, PHASE, step, T, type Config } from "./engine";
import { pack, unpack } from "./log";
const KEEP = 64, DELAY = 2, AHEAD = 22, CHUNK = 400;
export class Session {
  state: Float64Array; before: Float64Array; tick = 0; synced = false; desync = false; lastHeard = 0;
  readonly inputs: [number[], number[]] = [[], []];
  private snaps = Array.from({ length: KEEP }, () => null as Float64Array | null); private used = new Int32Array(KEEP);
  private acked = 0; private want: [number, number] = [0, 0]; private diff = 0; private theirDiff = 0; private skip = 0; private sums = new Map<number, number>();
  rollbacks = 0;
  constructor(seed: number, private cfg: Config, readonly seat: 0 | 1, private send: (text: string, reliable: boolean) => void) { this.state = newMatch(seed, cfg); this.before = this.state.slice(); }
  private get mine() { return this.inputs[this.seat]; }
  private get theirs() { return this.inputs[1 - this.seat]; }
  /** Call when a connection opens. The other side answers with anything missing here. */
  hello() { this.send(`h|${this.theirs.length}|${this.mine.length}`, true); }
  receive(text: string, now = Date.now()) {
    this.lastHeard = now;
    const [k, ...a] = text.split("|"), them = 1 - this.seat;
    if (k === "h") {
      const haveMine = +a[0], haveTheirs = +a[1];
      this.acked = Math.min(this.acked, haveMine);
      this.send(`s|${this.mine.length}|${this.theirs.length}`, true);
      for (let i = haveMine; i < this.mine.length; i += CHUNK) this.send(`l|${this.seat}|${i}|${pack(this.mine, Math.min(i + CHUNK, this.mine.length), i)}`, true);
      for (let i = haveTheirs; i < this.theirs.length; i += CHUNK) this.send(`l|${them}|${i}|${pack(this.theirs, Math.min(i + CHUNK, this.theirs.length), i)}`, true);
      if (!this.synced) this.hello();
    } else if (k === "n") {
      // The server's record of this player ends here. Send it what it is missing.
      for (let i = +a[0]; i < this.mine.length; i += CHUNK) this.send(`l|${this.seat}|${i}|${pack(this.mine, Math.min(i + CHUNK, this.mine.length), i)}`, true);
    } else if (k === "s") { this.want[them] = +a[0]; this.want[this.seat] = +a[1]; this.check(); }
    else if (k === "l") { if (+a[0] === them || !this.synced) this.add(+a[0], +a[1], unpack(a[2])); this.check(); }
    else if (k === "i") {
      this.add(them, +a[0], unpack(a[4])); this.acked = Math.max(this.acked, +a[1]);
      this.diff += (this.tick - +a[2] - this.diff) * 0.1; this.theirDiff = +a[3];
    } else if (k === "d") { const mine = this.sums.get(+a[0]); if (mine !== undefined && mine !== +a[1]) this.desync = true; }
  }
  private check() {
    if (this.synced || this.mine.length < this.want[this.seat] || this.theirs.length < this.want[1 - this.seat]) return;
    if (!this.mine.length) for (let i = 0; i < DELAY; i++) this.mine.push(0);
    this.synced = true;
    while (this.tick < Math.min(this.mine.length, this.theirs.length)) this.advance();
  }
  private add(seat: number, from: number, list: number[]) {
    const a = this.inputs[seat]; let wrong = Infinity;
    for (let i = 0; i < list.length; i++) { const t = from + i; if (t !== a.length) continue; a.push(list[i]); if (t < this.tick && this.used[t % KEEP] !== list[i] && t < wrong) wrong = t; }
    if (seat !== this.seat && wrong < this.tick) { const to = this.tick; this.state.set(this.snaps[wrong % KEEP]!); this.tick = wrong; this.rollbacks++; while (this.tick < to) this.advance(); }
  }
  private advance() {
    const t = this.tick, k = t % KEEP, them = this.theirs, last = them.length ? them[them.length - 1] : 0, r = t < them.length ? them[t] : last < COMMAND ? last : 0;
    if (this.snaps[k]) this.snaps[k]!.set(this.state); else this.snaps[k] = this.state.slice();
    this.before.set(this.state); this.used[k] = r;
    if (this.seat === 0) step(this.state, this.cfg, this.mine[t], r); else step(this.state, this.cfg, r, this.mine[t]);
    this.tick++;
    // Every five seconds, compare a state both sides are sure of.
    const old = this.tick - 1 - 40; if (old > 0 && old % 150 === 0 && them.length > old) { const s = this.snaps[old % KEEP]; if (s) { const d = digest(s); this.sums.set(old, d); this.send(`d|${old}|${d}`, true); } }
  }
  /** One step of play. Returns false while waiting for the other phone. */
  play(input: number): boolean {
    if (!this.synced) return false;
    if (this.tick - this.theirs.length >= AHEAD) { this.flush(); return false; }
    // Whoever is further ahead lets the other catch up.
    if ((this.diff - this.theirDiff) / 2 > 1.2 && ++this.skip >= 8) { this.skip = 0; return true; }
    this.mine.push(input); this.advance();
    if (this.tick % 2 === 0) this.flush();
    return true;
  }
  private flush() { this.send(`i|${this.acked}|${this.theirs.length}|${this.tick}|${this.diff.toFixed(1)}|${pack(this.mine, this.mine.length, Math.min(this.acked, this.mine.length))}`, false); }
  keepAlive() { if (this.synced) this.flush(); }
  /** True once full time is reached with inputs both sides have confirmed. */
  get done() { return this.state[T.phase] === PHASE.full && Math.min(this.mine.length, this.theirs.length) >= this.state[T.tick]; }
  logs(): [string, string] { const n = this.state[T.tick]; return [pack(this.inputs[0], n), pack(this.inputs[1], n)]; }
}
