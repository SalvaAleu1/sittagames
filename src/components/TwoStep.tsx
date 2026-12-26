"use client";
import qr from "qrcode-generator";
import { useEffect, useState, type FormEvent } from "react";
import { call } from "@/lib/client";
import { Problem, useAction } from "./Shell";
/** Turns two-step login on or off. */
export function TwoStep({ needed }: { needed: boolean }) {
  const a = useAction(), [on, setOn] = useState<boolean | null>(null), [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null), [off, setOff] = useState(false), [pic, setPic] = useState("");
  useEffect(() => { call("auth/two-step").then((r) => setOn(r.on), () => {}); }, []);
  useEffect(() => { if (setup) { const q = qr(0, "M"); q.addData(setup.uri); q.make(); setPic(q.createDataURL(5, 8)); } }, [setup]);
  if (on === null) return null;
  const send = (e: FormEvent<HTMLFormElement>, body: (f: FormData) => object, then: (r: any) => void) => { e.preventDefault(); const f = new FormData(e.currentTarget); a.run(async () => then(await call("auth/two-step", "POST", body(f)))); };
  return <section className="panel" id="two-step"><h2>Two-step login</h2>
    {on ? <><p className="up">On. Logging in needs your password and a code from your app.</p>{!off ? <button className="btn small line" onClick={() => setOff(true)}>Turn off</button> : <form onSubmit={(e) => send(e, (f) => ({ action: "off", password: f.get("password"), code: f.get("code") }), () => { setOn(false); setOff(false); })}><label className="field">Your password<input name="password" type="password" autoComplete="current-password" /></label><label className="field">Code from your app<input name="code" inputMode="numeric" autoComplete="one-time-code" /></label><Problem text={a.error} /><button className="btn red" disabled={a.busy}>Turn off</button></form>}</>
      : setup ? <><ol className="steps"><li>Install Google Authenticator or any authenticator app.</li><li>Scan this picture, or type the key into the app.</li><li>Enter the 6 digits the app shows.</li></ol>{pic && <img src={pic} alt="Code to scan with your authenticator app" width="200" height="200" />}<p className="code" style={{ fontSize: "1rem", wordBreak: "break-all" }}>{setup.secret.replace(/(.{4})/g, "$1 ")}</p><p className="soft">Write this key on paper and keep it safe. It gets you back in if you lose this phone.</p>
        <form onSubmit={(e) => send(e, (f) => ({ action: "confirm", code: f.get("code") }), () => { setOn(true); setSetup(null); })}><label className="field">6-digit code<input name="code" inputMode="numeric" autoComplete="one-time-code" /></label><Problem text={a.error} /><button className="btn red" disabled={a.busy}>Turn on</button></form></>
      : <><p>{needed ? "You handle money, so you need this. " : ""}Adds a code from your phone to each login, so a stolen password is not enough.</p><form onSubmit={(e) => send(e, (f) => ({ action: "begin", password: f.get("password") }), setSetup)}><label className="field">Your password<input name="password" type="password" autoComplete="current-password" /></label><Problem text={a.error} /><button className="btn" disabled={a.busy}>Set up</button></form></>}
  </section>;
}
