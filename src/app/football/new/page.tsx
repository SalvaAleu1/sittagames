"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Choice, HALVES, LEVELS, LineupPicker, Shirt, TeamPicker, type Lineup } from "@/components/football/Picker";
import { StakePicker, stakeOf } from "@/components/Stake";
import { Loading, Problem, useAction, useMe } from "@/components/Shell";
import { call } from "@/lib/client";
import { COMPETITIONS, team, TEAMS } from "@/lib/football/teams";
const TITLE = { online: "Play online", computer: "Play the computer", season: "Start a competition", cup: "Make a cup" } as const;
export default () => <Suspense fallback={<Loading />}><New /></Suspense>;
function New() {
  const q = useSearchParams(), router = useRouter(), { me } = useMe(), a = useAction(), kind = (q.get("kind") ?? "online") as keyof typeof TITLE, comps = kind === "season" || kind === "cup";
  const [comp, setComp] = useState(comps ? "" : "any"), [mine, setMine] = useState(""), [theirs, setTheirs] = useState(""), [picking, setPicking] = useState<"mine" | "theirs">("mine"), [xi, setXi] = useState<Lineup | null>(null);
  const [half, setHalf] = useState<number>(2), [level, setLevel] = useState<0 | 1 | 2>(0), [open, setOpen] = useState(true), [size, setSize] = useState<4 | 8>(4), [twice, setTwice] = useState(false), [play, setPlay] = useState({ currency: "free", stake: "0" });
  if (!TITLE[kind]) return <div className="panel"><h1>Choose a way to play on the football page</h1></div>;
  if (kind !== "computer" && me && !me.user) { const next = encodeURIComponent(`/football/new?kind=${kind}`); return <div className="panel"><h1>Log in to {TITLE[kind].toLowerCase()}</h1><div className="row"><a className="btn red" href={`/signup?next=${next}`}>Create account</a><a className="btn line" href={`/login?next=${next}`}>Log in</a></div></div>; }
  if (!comp) return <section className="panel"><h1>{TITLE[kind]}</h1><div className="comps">{COMPETITIONS.map((c) => <button key={c.id} onClick={() => setComp(c.id)}><b>{c.name}</b><span>{c.kind === "league" ? `${c.teams.length} teams` : c.kind === "world" ? "48 countries" : "36 clubs"}</span></button>)}</div></section>;
  const only = comps ? comp : undefined;
  if (!mine || (picking === "theirs" && !theirs)) return <section className="panel"><h1>{picking === "theirs" ? "Choose their team" : "Choose your team"}</h1>{picking === "theirs" && <button className="btn" onClick={() => setTheirs(TEAMS[Math.floor(Math.random() * TEAMS.length)].id)}>Any team</button>}<TeamPicker value="" only={only} onPick={(t) => (picking === "theirs" ? setTheirs(t) : (setMine(t), setPicking(kind === "computer" ? "theirs" : "mine")))} /></section>;
  const go = () => a.run(async () => {
    const pick = { team: mine, form: xi!.form, line: xi!.line.map((p) => p.name) };
    if (kind === "online") router.push(`/football/play/${(await call("football/games", "POST", { ...pick, half, knockout: false, private: !open, ...stakeOf(play) })).id}`);
    else if (kind === "computer") router.push(`/football/play/computer?t=${mine}&o=${theirs}&half=${half}&level=${level}`);
    else if (kind === "season") router.push(`/football/season/${(await call("football/campaigns", "POST", { competition: comp, team: mine, half, level, twice })).id}`);
    else router.push(`/football/cup/${(await call("football/cups", "POST", { competition: comp, size, half, private: !open, team: mine, ...stakeOf(play) })).id}`);
  });
  return <section className="panel stack"><h1>{TITLE[kind]}</h1>
    <div className="row pair"><button className="team-now" onClick={() => { setMine(""); setPicking("mine"); }}><Shirt id={mine} size={44} /><b>{team(mine)!.name}</b><small>Change</small></button>{kind === "computer" && <button className="team-now" onClick={() => { setTheirs(""); setPicking("theirs"); }}><Shirt id={theirs} size={44} /><b>{team(theirs)!.name}</b><small>Change</small></button>}</div>
    {(kind === "online" || kind === "cup") && <StakePicker players={kind === "cup" ? size : 2} currency={play.currency} stake={play.stake} set={setPlay} />}
    <Choice label="Match length" value={half} options={HALVES} onPick={setHalf} />
    {(kind === "computer" || kind === "season") && <Choice label="Level" value={level} options={LEVELS.map((l, i) => [i as 0 | 1 | 2, l] as const)} onPick={setLevel} />}
    {kind === "season" && COMPETITIONS.find((c) => c.id === comp)!.kind === "league" && <Choice label="Season" value={twice} options={[[false, `${COMPETITIONS.find((c) => c.id === comp)!.teams.length - 1} games`], [true, `${COMPETITIONS.find((c) => c.id === comp)!.teams.length * 2 - 2} games`]]} onPick={setTwice} />}
    {kind === "cup" && <Choice label="Players" value={size} options={[[4, "4"], [8, "8"]]} onPick={setSize} />}
    {(kind === "online" || kind === "cup") && <Choice label="Who can join" value={open} options={[[true, "Anyone"], [false, "Only with my link"]]} onPick={setOpen} />}
    <h2>Your eleven</h2><LineupPicker id={mine} onChange={setXi} />
    <Problem text={a.error} /><button className="btn red big" disabled={!xi || a.busy} onClick={go}>{kind === "computer" ? "Kick off" : kind === "online" ? "Find an opponent" : "Start"}</button></section>;
}
