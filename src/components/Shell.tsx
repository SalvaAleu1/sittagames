"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { call, money, num, startsIn, when } from "@/lib/client";
import { Mark } from "./Brand";

export interface Me {
  user: null | { username: string; role: string; rating: number; ranked_games: number; wins: number; losses: number; score: number; balance: number; daily: boolean };
  cash?: { stage: "TEST" | "SSP"; open: boolean; balance: number; agent: boolean; wallet: boolean; football?: boolean; limits?: [number, number] };
  match?: { id: string; kind: string; status: string } | null; room?: { id: string; starts_at: string; stake: number; currency: string; open: boolean } | null; football?: { id: string; status: string; cup: string | null } | null; tournament?: { id: string; name: string; starts_at: string; status: string } | null; dailyPoints?: number;
}
const Ctx = createContext<{ me: Me | null; error: string; refresh: () => Promise<void> }>({ me: null, error: "", refresh: async () => {} });
export const useMe = () => useContext(Ctx);

const TABS = [["/", "Games"], ["/tournaments", "Tournaments"], ["/leaderboard", "Leaders"], ["/me", "You"]];
export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [me, setMe] = useState<Me | null>(null), [error, setError] = useState("");
  const refresh = useCallback(async () => { try { setMe(await call("me")); setError(""); } catch (e: any) { setError(e.message); } }, []);
  const inGame = path.startsWith("/match/") || path === "/practice" || path === "/dominoes/practice" || path.startsWith("/football/play"), inRoom = path.startsWith("/room/");
  useEffect(() => { refresh(); }, [refresh, path]);
  const signedIn = !!me?.user, cash = me?.cash, hasWallet = !!cash && (cash.open || cash.wallet) && !cash.agent && me?.user?.role !== "admin";
  const tabs = [...TABS.slice(0, 1), ...(cash?.agent ? [["/agent", "Counter"]] : me?.user?.role === "admin" ? [["/office", "Money"]] : hasWallet ? [["/wallet", "Wallet"]] : []), ...TABS.slice(2)];
  useEffect(() => {
    if (inGame || !signedIn) return;
    const t = setInterval(() => { if (!document.hidden) refresh(); }, 12000);
    const v = () => { if (!document.hidden) refresh(); };
    document.addEventListener("visibilitychange", v);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); };
  }, [inGame, refresh, signedIn]);
  const m = me?.match;
  return (
    <Ctx.Provider value={{ me, error, refresh }}>
      <header className="top">
        <Link href="/" className="brand" aria-label="Sitta home"><Mark /><span>Sitta</span></Link>
        {me && (me.user ? <span className="row purse">{hasWallet && cash.wallet && <Link href="/wallet" className="points"><b>{money(cash.balance, cash.stage)}</b></Link>}<Link href="/me" className="points"><b>{num(me.user.balance)}</b> coins</Link></span> : <Link href="/login" className="btn small ink">Log in</Link>)}
      </header>
      {!inGame && m?.status === "active" && <Link href={`/match/${m.id}`} className="banner live">{m.kind === "tournament" ? "Your tournament match is ready." : "You are in a game."} <b>Go to game</b></Link>}
      {!inGame && !m && me?.football && <Link href={me.football.cup && me.football.status === "ready" ? `/football/cup/${me.football.cup}` : `/football/play/${me.football.id}`} className="banner live">{me.football.cup && me.football.status === "ready" ? "Your cup match is ready." : me.football.status === "open" ? "Your football game is waiting for a player." : "You are in a football game."} <b>Go to game</b></Link>}
      {!inGame && !inRoom && !m && me?.room && <Link href={`/room/${me.room.id}`} className={`banner ${me.room.open ? "live" : ""}`}>{me.room.open ? <>Your game&apos;s waiting room is open. <b>Go in</b></> : `Your ${money(me.room.stake, me.room.currency)} game starts ${startsIn(me.room.starts_at).toLowerCase()}`}</Link>}
      {!inGame && !inRoom && !m && !me?.room?.open && me?.tournament && !path.startsWith("/tournaments/") && <Link href={`/tournaments/${me.tournament.id}`} className="banner">{me.tournament.status === "running" ? `${me.tournament.name} is running. Your next match will open here.` : `${me.tournament.name} starts ${when(me.tournament.starts_at)}`}</Link>}
      <main className={inGame ? "game" : ""}>{children}</main>
      {!inGame && <footer>{cash?.open && <Link href="/counters">Counters</Link>}<Link href="/help">Help</Link><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link>{me?.user?.role === "admin" && <Link href="/admin">Admin</Link>}</footer>}
      {signedIn && !inGame && <nav className="tabs" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }} aria-label="Main">{tabs.map(([h, t]) => <Link key={h} href={h} aria-current={(h === "/" ? !["/wallet", "/agent", "/office", "/leaderboard", "/me", "/admin"].some((p) => path.startsWith(p)) : path.startsWith(h)) ? "page" : undefined}>{t}</Link>)}</nav>}
    </Ctx.Provider>
  );
}
/** Shows children only to signed-in players and offers the way in to everyone else. */
export function Members({ children, why }: { children: ReactNode; why: string }) {
  const { me, error, refresh } = useMe();
  const path = usePathname();
  if (!me) return error ? <div className="panel"><p>{error}</p><button className="btn ink" onClick={refresh}>Try again</button></div> : <Loading />;
  if (!me.user) return <div className="panel"><h1>{why}</h1><div className="row"><Link className="btn red" href={`/signup?next=${path}`}>Create account</Link><Link className="btn line" href={`/login?next=${path}`}>Log in</Link></div></div>;
  return <>{children}</>;
}
export const Loading = () => <div className="loading" role="status"><Mark size={52} /><span>Loading</span></div>;
/** Runs one action at a time and keeps its error message. */
export function useAction() {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const run = async (fn: () => Promise<unknown>) => { if (busy) return; setBusy(true); setError(""); try { await fn(); } catch (e: any) { setError(e.message); } finally { setBusy(false); } };
  return { busy, error, run, setError };
}
export const Problem = ({ text }: { text: string }) => (text ? <p className="problem" role="alert">{text}</p> : null);
