import { listCounters } from "@/lib/server/cash";
export const dynamic = "force-dynamic";
export default async function Counters() {
  const list = await listCounters(), towns = [...new Set(list.map((c) => c.town as string))];
  return <><h1>Counters</h1><p>Deposit and withdraw only at these counters. Always take your receipt number, and check that it shows in your wallet before you leave.</p>
    {!list.length && <section className="panel"><p>No counters are open yet.</p></section>}
    {towns.map((t) => <section className="panel" key={t}><h2>{t}</h2><ul className="list">{list.filter((c) => c.town === t).map((c) => <li key={c.counter}><span>{c.counter}<small>{c.address}</small></span><a href={`tel:${c.phone}`}>{c.phone}</a></li>)}</ul></section>)}</>;
}
