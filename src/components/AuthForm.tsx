"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { call, safeNext } from "@/lib/client";
import { Problem, useAction, useMe } from "./Shell";

const TEXT = { signup: ["Create your account", "Create account"], login: ["Log in", "Log in"], recover: ["Set a new password", "Set new password"] } as const;
export function AuthForm({ kind }: { kind: keyof typeof TEXT }) {
  const router = useRouter(), q = useSearchParams(), next = safeNext(q.get("next")), keep = q.get("next") ? `?next=${encodeURIComponent(next)}` : "";
  const { refresh } = useMe(), { busy, error, run } = useAction();
  const [recovery, setRecovery] = useState(""), [show, setShow] = useState(false), [step, setStep] = useState(false);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run(async () => {
      const r = await call(`auth/${kind}`, "POST", { username: f.get("username"), password: f.get("password"), ...(kind === "signup" ? { adult: f.get("adult") === "on" } : {}), ...(kind === "recover" ? { code: f.get("code") } : {}), ...(step ? { step: f.get("step") } : {}) }).catch((e) => { if (e.code === "totp" && !step) { setStep(true); return null; } throw e; });
      if (!r) return;
      if (r.recovery) setRecovery(r.recovery); else router.push(next);
      await refresh();
    });
  };
  if (recovery) return <Recovery code={recovery} onDone={() => router.push(next)} />;
  return (
    <div className="panel narrow">
      <h1>{TEXT[kind][0]}</h1>
      <form onSubmit={submit} noValidate>
        <label className="field">Username<input name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={40} required />{kind === "signup" && <small>3 to 16 letters, numbers or underscores. Other players see this.</small>}</label>
        {kind === "recover" && <label className="field">Recovery code<input name="code" autoComplete="off" autoCapitalize="characters" placeholder="XXXX-XXXX-XXXX" required /><small>You were given this when you created your account.</small></label>}
        <label className="field">{kind === "recover" ? "New password" : "Password"}<input name="password" type={show ? "text" : "password"} autoComplete={kind === "login" ? "current-password" : "new-password"} required />{kind !== "login" && <small>At least 8 characters.</small>}</label>
        <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />Show password</label>
        {kind === "signup" && <label className="check"><input type="checkbox" name="adult" /><span>I am 13 or older and accept the <Link href="/terms">terms</Link>.</span></label>}
        {step && <label className="field">6-digit code<input name="step" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={7} /><small>From your authenticator app.</small></label>}
        <Problem text={error} />
        <button className="btn red big" disabled={busy}>{busy ? "One moment" : TEXT[kind][1]}</button>
      </form>
      {kind === "signup" ? <p>Already playing? <Link href={`/login${keep}`}>Log in</Link></p> : kind === "login" ? <p>New here? <Link href={`/signup${keep}`}>Create account</Link>. Or <Link href="/recover">reset a forgotten password</Link>.</p> : <p><Link href="/login">Back to log in</Link></p>}
    </div>
  );
}
export function Recovery({ code, onDone }: { code: string; onDone: () => void }) {
  const [saved, setSaved] = useState(false), [copied, setCopied] = useState(false);
  return (
    <div className="panel narrow">
      <h1>Save your recovery code</h1>
      <p>This is the only way to get back in if you forget your password. We cannot show it again, so write it down or take a screenshot.</p>
      <div className="code">{code}</div>
      <button className="btn line" onClick={() => navigator.clipboard?.writeText(code).then(() => setCopied(true), () => {})}>{copied ? "Copied" : "Copy code"}</button>
      <label className="check"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />I have saved my code</label>
      <button className="btn red big" disabled={!saved} onClick={onDone}>Continue</button>
    </div>
  );
}
