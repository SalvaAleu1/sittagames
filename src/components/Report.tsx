"use client";
import { useState, type FormEvent } from "react";
import { Problem, useAction } from "./Shell";
import { Sums } from "./Money";
import { call, money, num, when } from "@/lib/client";

const juba = (back = 0) => new Date(Date.now() + 2 * 3600000 - back * 86400000).toISOString().slice(0, 10);
const cell = (v: unknown) => { let s = v === null || v === undefined ? "" : String(v); if (/^[=+\-@\t\r]/.test(s) && isNaN(Number(s))) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** Used by an agent for their own counter, and by head office for one counter or all. */
export function Report({ agents }: { agents?: { id: string; counter: string; town: string }[] }) {
  const a = useAction(), [r, setR] = useState<any>(null), [from, setFrom] = useState(juba()), [to, setTo] = useState(juba());
  const make = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const agent = new FormData(e.currentTarget).get("agent"); a.run(async () => setR(await call("cash/report", "POST", { from, to, ...(agent ? { agent } : {}) }))); };
  const m = (n: number) => money(n, r?.stage ?? "SSP");
  const csv = () => {
    const rows = [["Date and time (Juba)", "Type", "Receipt", "Player", "Name", "Counter", "Town", "Agent", "Cash in", "Cash out", "Fee", "Note"], ...r.lines.map((l: any) => [new Date(+new Date(l.at) + 7200000).toISOString().slice(0, 19).replace("T", " "), l.type, l.receipt, l.player, l.name, l.counter, l.town, l.agent, l.cash_in, l.cash_out, l.fee, l.reversed ? "Later reversed" : ""])];
    const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map((x) => x.map(cell).join(",")).join("\r\n")], { type: "text/csv" })), link = document.createElement("a");
    link.href = url; link.download = `sitta-${r.stage === "TEST" ? "test-" : ""}report-${r.from}-to-${r.to}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <>
      <form className="panel no-print" onSubmit={make}><h2>Make a report</h2>
        <div className="row">{[["Today", 0, 0], ["Yesterday", 1, 1], ["Last 7 days", 6, 0], ["Last 30 days", 29, 0]].map(([t, f, e]) => <button type="button" key={t} className="btn small line" onClick={() => { setFrom(juba(Number(f))); setTo(juba(Number(e))); }}>{t}</button>)}</div>
        <div className="filters"><label className="field">From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label className="field">To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label></div>
        {agents && <label className="field">Counter<select name="agent"><option value="">All counters</option>{agents.map((x) => <option key={x.id} value={x.id}>{x.counter}, {x.town}</option>)}</select></label>}
        <Problem text={a.error} /><button className="btn red" disabled={a.busy}>Make report</button></form>
      {r && <section className="panel report">
        <div className="split"><h2>Sitta cash report</h2><div className="row no-print"><button className="btn small line" onClick={csv}>Download for Excel</button><button className="btn small line" onClick={() => window.print()}>Print or save PDF</button></div></div>
        {r.stage === "TEST" && <p className="testing">Training money. These are not real transactions.</p>}
        <p>{r.from === r.to ? r.from : `${r.from} to ${r.to}`}, Juba time. {r.agents.length === 1 ? `${r.agents[0].counter}, ${r.agents[0].town}, agent ${r.agents[0].full_name}` : `${r.agents.length} counters`}.<br /><span className="soft">Made by {r.madeBy}, {when(r.madeAt)}</span></p>
        {r.matches ? <p className="up">Checked: this report matches the ledger exactly.</p> : <p className="problem">This report does not match the ledger. Do not sign it. Tell head office.</p>}
        <Sums rows={[["Cash held at the start", m(r.total.opening)], ["Deposits taken", m(r.total.deposits)], ["Received from head office", m(r.total.received)], ["Paid to players", m(-r.total.paid)], ["Handed to head office", m(-r.total.handed)]]} total={["Cash that must be held at the end", m(r.total.closing)]} />
        <p>Withdrawal fees kept: <b>{m(r.total.withdrawFees)}</b></p>
        {r.business && <><h2>Business</h2><Sums rows={[[`10% from winners, ${num(r.business.rounds)} ${r.business.rounds === 1 ? "round" : "rounds"}`, m(r.business.game_fees)], ["10% withdrawal fees", m(r.business.withdraw_fees)], ["Tax paid", m(-r.business.tax)], ["Agent commission paid", m(-r.business.commission)], ["Other costs", m(-r.business.expense)]]} total={["Net margin for this period", m(r.business.margin)]} />{r.business.profit_taken > 0 && <p>Profit taken out in this period: {m(r.business.profit_taken)}</p>}</>}
        {r.agents.length > 1 && <><h2>By counter</h2><div className="scroll"><table className="wide-table"><thead><tr><th className="l">Counter</th><th>Start</th><th>Deposits</th><th>From office</th><th>Paid out</th><th>To office</th><th>End</th></tr></thead><tbody>{r.agents.map((x: any) => <tr key={x.id}><td className="l">{x.counter}, {x.town}<br /><small>{x.full_name}</small></td>{["opening", "deposits", "received", "paid", "handed", "closing"].map((k) => <td key={k}>{num(x[k])}</td>)}</tr>)}</tbody></table></div></>}
        {r.counts.length > 0 && <><h2>Cash counts</h2><div className="scroll"><table className="wide-table"><thead><tr><th className="l">When</th><th>Expected</th><th>Counted</th><th>Difference</th><th className="l">Reason</th></tr></thead><tbody>{r.counts.map((c: any, i: number) => <tr key={i}><td className="l">{when(c.at)}{r.agents.length > 1 && <><br /><small>{c.counter}</small></>}</td><td>{num(c.expected)}</td><td>{num(c.counted)}</td><td>{num(c.counted - c.expected)}</td><td className="l">{c.note}</td></tr>)}</tbody></table></div></>}
        <h2>Every transaction</h2>{r.cut && <p className="problem">Only the latest {num(r.lines.length)} are listed. Choose a shorter period to see all of them.</p>}
        {r.lines.length ? <div className="scroll"><table className="wide-table"><thead><tr><th className="l">When</th><th className="l">Type</th><th className="l">Receipt</th><th className="l">Player</th><th>In</th><th>Out</th><th>Fee</th></tr></thead><tbody>{r.lines.map((l: any, i: number) => <tr key={i}><td className="l">{when(l.at)}</td><td className="l">{l.type}{l.reversed && " (later reversed)"}{r.agents.length > 1 && <><br /><small>{l.counter}</small></>}</td><td className="l">{l.receipt}</td><td className="l">{l.player}{l.name && <><br /><small>{l.name}</small></>}</td><td>{l.cash_in ? num(l.cash_in) : ""}</td><td>{l.cash_out ? num(l.cash_out) : ""}</td><td>{l.fee ? num(l.fee) : ""}</td></tr>)}</tbody></table></div> : <p>No cash changed hands in this period.</p>}
        <p style={{ marginTop: "1.5rem" }}>Agent signature ____________________ &nbsp; Head office signature ____________________</p></section>}
    </>
  );
}
