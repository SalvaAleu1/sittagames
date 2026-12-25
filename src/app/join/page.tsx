"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import Link from "next/link";
import { Loading, Problem, useAction, useMe } from "@/components/Shell";
import { call } from "@/lib/client";
function Join() {
  const code = (useSearchParams().get("code") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5), { me } = useMe(), router = useRouter(), a = useAction();
  const [typed, setTyped] = useState(code), next = encodeURIComponent(`/join?code=${typed}`);
  if (!me) return <Loading />;
  return (
    <div className="panel narrow"><h1>Join your friend's game</h1>
      <label className="field">Game code<input value={typed} maxLength={5} autoCapitalize="characters" onChange={(e) => setTyped(e.target.value.toUpperCase())} /></label>
      <Problem text={a.error} />
      {me.user ? <button className="btn red big" disabled={a.busy} onClick={() => a.run(async () => router.push(`/match/${(await call("matches/join", "POST", { code: typed })).id}`))}>Join game</button>
        : <><p>You need an account so your friend knows who they are playing.</p><Link className="btn red big" href={`/signup?next=${next}`}>Create account</Link><Link className="btn line" href={`/login?next=${next}`}>Log in</Link></>}
    </div>);
}
export default () => <Suspense><Join /></Suspense>;
