import type { Metadata } from "next";
import Link from "next/link";
import { settings } from "@/lib/server/cash";
import { DEPOSIT_CODE_HOURS, FEE_PERCENT, WITHDRAW_CODE_DAYS, WITHDRAW_FEE_PERCENT } from "@/lib/rules";
export const metadata: Metadata = { title: "Help" };
export const dynamic = "force-dynamic";
export default async function Help() {
  const s = await settings().catch(() => null), cash = !!s?.open && s.stage === "SSP", wa = s?.support_whatsapp?.replace(/\D/g, "");
  return <article className="panel prose"><h1>Help</h1>
    <h2>Talk to us</h2>{s && (s.support_phone || wa || s.support_email) ? <ul>{s.support_phone && <li>Phone: <a href={`tel:${s.support_phone.replace(/\s/g, "")}`}>{s.support_phone}</a></li>}{wa && <li>WhatsApp: <a href={`https://wa.me/${wa}`}>{s.support_whatsapp}</a></li>}{s.support_email && <li>Email: <a href={`mailto:${s.support_email}`}>{s.support_email}</a></li>}</ul> : <p>Contact details will be shown here soon.</p>}
    <h2>Playing</h2><ul><li><Link href="/rules">Ludo rules</Link>, <Link href="/football/rules">football rules</Link> and <Link href="/dominoes/rules">dominoes rules</Link>.</li><li>Coins are free. Collect more each day on the ludo or dominoes page.</li><li>Lost your connection? Open the game again. You keep your place if you are quick.</li><li>Football feels slow? Close other apps, then run the <Link href="/football/check">connection test</Link>.</li></ul>
    <h2>Your account</h2><ul><li>Forgot your password? Use your <Link href="/recover">recovery code</Link>. If you lost that too, contact us from the phone number in your wallet.</li><li>We never ask for your password, recovery code or withdrawal code.</li></ul>
    {cash && <><h2>Cash</h2><ul><li>Deposit: get a code in your wallet, then take it and the cash to a <Link href="/counters">counter</Link> within {DEPOSIT_CODE_HOURS} hours. No fee.</li><li>Games: the winner gets the pot less {FEE_PERCENT}%.</li><li>Withdraw: get a code and show it with your ID within {WITHDRAW_CODE_DAYS} days. The fee is {WITHDRAW_FEE_PERCENT}%.</li><li>No receipt number in your wallet means the money did not reach us. Do not leave the counter without it.</li></ul></>}
    <h2>Play safely</h2><p>Cash games are for people aged 18 or over. Only stake what you can afford to lose. You can set a daily limit or take a break in your wallet. If playing is causing you problems, stop and talk to someone you trust, or contact us and we will close your cash wallet.</p></article>;
}
