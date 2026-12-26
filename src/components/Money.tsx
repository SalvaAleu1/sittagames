"use client";
import { money } from "@/lib/client";
/** Digits only, so a stray letter or dot can never change an amount. */
export function Amount({ label, value, set, hint, name }: { label: string; value: string; set: (v: string) => void; hint?: string; name?: string }) {
  return <label className="field">{label}<input name={name} inputMode="numeric" autoComplete="off" value={value} onChange={(e) => set(e.target.value.replace(/\D/g, "").slice(0, 9))} />{(value || hint) && <small>{value ? money(Number(value), "SSP") : hint}</small>}</label>;
}
export const TestNote = ({ stage }: { stage: string }) => (stage === "TEST" ? <p className="testing">Test money. Use it to practise. It is not real, and no cash should change hands.</p> : null);
export const Sums = ({ rows, total }: { rows: [string, string][]; total?: [string, string] }) => <dl className="sums">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}{total && <div className="total"><dt>{total[0]}</dt><dd>{total[1]}</dd></div>}</dl>;
export const spaced = (code: string) => code.replace(/(\d{4})(?=\d)/g, "$1 ");
