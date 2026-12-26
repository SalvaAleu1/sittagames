"use client";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ComputerMatch } from "@/components/football/useComputer";
import { team } from "@/lib/football/teams";
export default () => <Suspense><Play /></Suspense>;
function Play() {
  const q = useSearchParams(), t = q.get("t") ?? "", o = q.get("o") ?? "", half = Math.min(5, Math.max(1, Number(q.get("half")) || 2)), level = Math.min(2, Math.max(0, Number(q.get("level") ?? 1))) as 0 | 1 | 2;
  if (!team(t) || !team(o)) return <div className="panel narrow"><h1>Choose two teams first</h1><a className="btn" href="/football/new?kind=computer">Choose teams</a></div>;
  return <ComputerMatch teams={[t, o]} seat={0} half={half} level={level} knockout={false} after={(_, again) => <div className="row"><button className="btn red" onClick={again}>Play again</button><a className="btn line" href="/football">Football</a></div>} />;
}
