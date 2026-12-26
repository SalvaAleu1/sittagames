import { createHash, createHmac, randomBytes } from "node:crypto";
import type { Seat } from "../engine";
/**
 * Every match has one secret seed. Its SHA-256 hash is shown before the first
 * roll and the seed itself after the match, so anyone can recompute the dice.
 */
export const newSeed = () => randomBytes(32).toString("hex");
export const hashSeed = (seed: string) => createHash("sha256").update(seed).digest("hex");
const hmac = (seed: string, msg: string) => createHmac("sha256", seed).update(msg).digest();
export function dieFor(seed: string, roll: number): number {
  for (let round = 0; ; round++)
    for (const b of hmac(seed, `roll:${roll}:${round}`)) if (b < 252) return (b % 6) + 1; // no modulo bias
}
export const firstSeat = (seed: string, players: number): Seat => hmac(seed, "first").readUInt32BE(0) % players;
