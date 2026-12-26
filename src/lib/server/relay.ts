/**
 * Passes messages between the two phones in a football game.
 * The phones may be connected to different server instances, so Postgres NOTIFY carries messages between instances.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { pack, unpack } from "../football/log";
export interface Socket { send(data: string): void; close(code?: number, reason?: string): void }
const CHANNEL = "sitta_football";
export class Hub {
  private id = randomUUID().slice(0, 8);
  private seats = new Map<string, Socket>();
  private client: pg.Client | null = null;
  private opening: Promise<pg.Client> | null = null;
  private url: string;
  constructor(url: string) { this.url = url; }
  private async db(): Promise<pg.Client> {
    if (this.client) return this.client;
    return (this.opening ??= (async () => {
      const c = new pg.Client({ connectionString: this.url, connectionTimeoutMillis: 8000 });
      const drop = () => { if (this.client === c) this.client = null; this.opening = null; };
      c.on("error", drop); c.on("end", drop);
      c.on("notification", (m) => {
        const [from, game, seat, kind, ...rest] = (m.payload ?? "").split("\n"), key = `${game}:${seat}`;
        if (from === this.id) return;
        // The player has connected somewhere else, so the connection here is old.
        if (kind === "here") { this.seats.get(key)?.close(4001, "replaced"); this.seats.delete(key); }
        else this.seats.get(key)?.send(rest.join("\n"));
      });
      try { await c.connect(); await c.query(`LISTEN ${CHANNEL}`); } catch (e) { this.opening = null; throw e; }
      this.client = c; this.opening = null; return c;
    })());
  }
  private async tell(game: string, seat: number, kind: string, text: string) { const c = await this.db(); await c.query("SELECT pg_notify($1,$2)", [CHANNEL, [this.id, game, seat, kind, text].join("\n")]); }
  async join(game: string, seat: number, s: Socket) {
    const key = `${game}:${seat}`, old = this.seats.get(key);
    this.seats.set(key, s); if (old && old !== s) old.close(4001, "replaced");
    await this.tell(game, seat, "here", "");
  }
  leave(game: string, seat: number, s: Socket) {
    const key = `${game}:${seat}`; if (this.seats.get(key) === s) this.seats.delete(key);
    if (!this.seats.size && this.client) { const c = this.client; this.client = null; c.end().catch(() => {}); }
  }
  /** Sends text from one seat to the other. */
  pass(game: string, from: number, text: string) {
    if (text.length > 7000) return;
    const to = this.seats.get(`${game}:${1 - from}`);
    if (to) to.send(text); else this.tell(game, 1 - from, "msg", text).catch(() => {});
  }
}
/** Writes down one player's inputs as they pass. The first version of each step stands and cannot be changed. */
export class Recorder {
  private pending: number[] = []; private saving: Promise<void> = Promise.resolve();
  private game: string; private seat: number; private next: number; private save: (start: number, len: number, data: string) => Promise<void>;
  constructor(game: string, seat: number, next: number, save: (start: number, len: number, data: string) => Promise<void>) { this.game = game; this.seat = seat; this.next = next; this.save = save; }
  /** How many steps are known, saved or about to be. */
  get length() { return this.next + this.pending.length; }
  hear(text: string) {
    const p = text.split("|"), at = p[0] === "i" ? 1 : p[0] === "l" && Number(p[1]) === this.seat ? 2 : 0; if (!at) return;
    const from = Number(p[at]), skip = this.length - from; if (!Number.isInteger(from) || from < 0 || skip < 0) return;
    let list: number[]; try { list = unpack(p[p.length - 1], 2000); } catch { return; }
    if (this.length + list.length - skip <= 60000) this.pending.push(...list.slice(skip));
  }
  flush() {
    if (!this.pending.length) return this.saving; const list = this.pending, start = this.next; this.pending = []; this.next += list.length;
    return (this.saving = this.saving.then(() => this.save(start, list.length, pack(list))));
  }
}
const g = globalThis as unknown as { __hub?: Hub };
export const hub = () => (g.__hub ??= new Hub(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || ""));
