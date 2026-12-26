/** Teams a player can pick. Colours are plain team colours: Sitta uses no badges, logos or copied kits. */
export interface Team { id: string; name: string; page: string; colours: [string, string]; nation: boolean }
const clubs = `Arsenal|Arsenal F.C.|e2231a|ffffff
Aston Villa|Aston Villa F.C.|7a1f3d|a5cfee
Bournemouth|AFC Bournemouth|d3172a|111111
Brentford|Brentford F.C.|e30613|ffffff
Brighton|Brighton & Hove Albion F.C.|0a55b5|ffffff
Chelsea|Chelsea F.C.|1a3fb5|ffffff
Coventry City|Coventry City F.C.|77bbe8|12275a
Crystal Palace|Crystal Palace F.C.|1b458f|c4122e
Everton|Everton F.C.|1f4aa8|ffffff
Fulham|Fulham F.C.|f7f7f7|111111
Hull City|Hull City A.F.C.|f5a12d|111111
Ipswich Town|Ipswich Town F.C.|2a52be|ffffff
Leeds United|Leeds United F.C.|fafafa|1d428a
Liverpool|Liverpool F.C.|c8102e|ffffff
Manchester City|Manchester City F.C.|6cabdd|ffffff
Manchester United|Manchester United F.C.|da1a28|ffffff
Newcastle United|Newcastle United F.C.|26262a|ffffff
Nottingham Forest|Nottingham Forest F.C.|d31124|ffffff
Sunderland|Sunderland A.F.C.|e0202c|ffffff
Tottenham Hotspur|Tottenham Hotspur F.C.|fcfcfc|132257
Alavés|Deportivo Alavés|1753b5|ffffff
Athletic Bilbao|Athletic Bilbao|e0222c|ffffff
Atlético Madrid|Atlético Madrid|cb3524|ffffff
Barcelona|FC Barcelona|a0123f|17428a
Celta Vigo|RC Celta de Vigo|8ac3ee|ffffff
Deportivo A Coruña|Deportivo de A Coruña|2b62c0|ffffff
Elche|Elche CF|f5f5f5|067a3c
Espanyol|RCD Espanyol|2a7bc8|ffffff
Getafe|Getafe CF|14489c|ffffff
Levante|Levante UD|9e1b44|11409a
Málaga|Málaga CF|5aa4dc|ffffff
Osasuna|CA Osasuna|c41230|10275a
Racing Santander|Racing de Santander|f6f6f6|0a7a3f
Rayo Vallecano|Rayo Vallecano|f7f7f7|dd2030
Real Betis|Real Betis|0a954a|ffffff
Real Madrid|Real Madrid CF|ffffff|2a2f7a
Real Sociedad|Real Sociedad|1660b0|ffffff
Sevilla|Sevilla FC|f8f8f8|d4152a
Valencia|Valencia CF|fbfbfb|111111
Villarreal|Villarreal CF|fbe122|10457f
Augsburg|FC Augsburg|f4f4f4|ba3733
Union Berlin|1. FC Union Berlin|e01020|ffffff
Werder Bremen|SV Werder Bremen|1d9053|ffffff
Borussia Dortmund|Borussia Dortmund|fde100|111111
Elversberg|SV Elversberg|f4f4f4|1b1b1b
Eintracht Frankfurt|Eintracht Frankfurt|1c1c1e|e1000f
Freiburg|SC Freiburg|d5202c|111111
Hamburg|Hamburger SV|f7f7f7|0a3f86
Hoffenheim|TSG 1899 Hoffenheim|1c63b7|ffffff
Köln|1. FC Köln|f9f9f9|e30613
RB Leipzig|RB Leipzig|f6f6f6|dd0741
Bayer Leverkusen|Bayer 04 Leverkusen|e32221|111111
Mainz 05|1. FSV Mainz 05|c3141e|ffffff
Mönchengladbach|Borussia Mönchengladbach|f8f8f8|1a1a1a
Bayern Munich|FC Bayern Munich|dc052d|ffffff
Paderborn|SC Paderborn 07|0f5ba8|111111
Schalke 04|FC Schalke 04|0b4ea2|ffffff
Stuttgart|VfB Stuttgart|f9f9f9|e32219
Atalanta|Atalanta BC|1b6bb4|111111
Bologna|Bologna FC 1909|a0242e|1a2f5a
Cagliari|Cagliari Calcio|a81f3a|12305a
Como|Como 1907|0b4fa0|ffffff
Fiorentina|ACF Fiorentina|5b2c91|ffffff
Frosinone|Frosinone Calcio|fdd615|11489b
Genoa|Genoa CFC|a5192f|12254c
Inter Milan|Inter Milan|0b5fb0|111111
Juventus|Juventus FC|f4f4f4|111111
Lazio|SS Lazio|87ceeb|ffffff
Lecce|US Lecce|f8d30c|d81e2c
AC Milan|AC Milan|d0122a|111111
Monza|AC Monza|dd1732|ffffff
Napoli|SSC Napoli|199fd9|ffffff
Parma|Parma Calcio 1913|fafafa|1a1a1a
Roma|AS Roma|8e1f2f|f0b323
Sassuolo|US Sassuolo Calcio|10a651|111111
Torino|Torino FC|8a1e2c|ffffff
Udinese|Udinese Calcio|f5f5f5|111111
Venezia|Venezia FC|1b1b1b|f28c28
Paris Saint-Germain|Paris Saint-Germain FC|12264f|da291c
Sporting CP|Sporting CP|0f8a50|ffffff
Porto|FC Porto|1553a5|ffffff
Club Brugge|Club Brugge KV|1070b8|111111
PSV Eindhoven|PSV Eindhoven|e4141f|ffffff
Feyenoord|Feyenoord|e0202b|ffffff
Lille|Lille OSC|e01e33|1b2550
Bodø/Glimt|FK Bodø/Glimt|ffe60a|111111
Fenerbahçe|Fenerbahçe S.K. (football)|fdec3a|122b63
Shakhtar Donetsk|FC Shakhtar Donetsk|f5801f|111111
Galatasaray|Galatasaray S.K. (football)|a4122e|fdb912
Slavia Prague|SK Slavia Prague|dd1a2b|ffffff
Slovan Bratislava|ŠK Slovan Bratislava|69b8ec|ffffff
AEK Athens|AEK Athens F.C.|ffd90f|111111
LASK|LASK|1b1b1b|ffffff
Lens|RC Lens|f0cb14|d4121f
Viking|Viking FK|12306f|ffffff
Sabah|Sabah FK (Azerbaijan)|1f7fc4|ffffff
Benfica|S.L. Benfica|e21a22|ffffff
Ajax|AFC Ajax|f7f7f7|d2122e
Celtic|Celtic F.C.|129348|ffffff
Rangers|Rangers F.C.|1b458f|ffffff
Marseille|Olympique de Marseille|f8f8f8|2faee0
Lyon|Olympique Lyonnais|f9f9f9|da0812
Monaco|AS Monaco FC|e4202c|ffffff`;
// World Cup 2026 groups in order, then more countries.
const nations = `Czech Republic|d7141a|ffffff
Mexico|0b6b47|ffffff
South Africa|fcb514|067a4b
South Korea|d6203a|111111
Bosnia and Herzegovina|1a3f9c|ffffff
Canada|d8202c|ffffff
Qatar|8a1538|ffffff
Switzerland|da1a21|ffffff
Brazil|fbdd1f|0a7d3e
Haiti|15329c|d21034
Morocco|c1272d|0a6233
Scotland|14234f|ffffff
Australia|fdc50a|0a5c3a
Paraguay|d52b1e|ffffff
Turkey|e30a17|ffffff
United States|f7f7f7|1b2a5c
Curaçao|1238a0|f9e814
Ecuador|fbd80d|12307c
Germany|fafafa|111111
Ivory Coast|f77f12|ffffff
Japan|142c8c|ffffff
Netherlands|f36c21|ffffff
Sweden|fdca0b|0a5fa8
Tunisia|e01020|ffffff
Belgium|dc2332|111111
Egypt|c8102e|ffffff
Iran|f6f6f6|d5202c
New Zealand|fdfdfd|111111
Cape Verde|0c3f9c|ffffff
Saudi Arabia|0a7a44|ffffff
Spain|c8102e|fabd1a
Uruguay|63b0e4|111111
France|1a2f7a|ffffff
Iraq|0a7f45|ffffff
Norway|d32030|12265a
Senegal|f7f7f7|0a8a45
Algeria|f8f8f8|0a7a3f
Argentina|75b2e2|ffffff
Austria|e0202b|ffffff
Jordan|d3202c|ffffff
Colombia|fcd30f|11307c
DR Congo|1583d8|d21034
Portugal|c4122c|0a6a35
Uzbekistan|f7f7f7|1590c8
Croatia|e6202a|ffffff
England|fdfdfd|14234c
Ghana|f9f9f9|111111
Panama|d8152a|ffffff
South Sudan|f6f6f6|0a5c9e
Nigeria|0a8a4f|ffffff
Cameroon|0a7a4c|d2122e
Kenya|d2202c|111111
Uganda|fcdc04|111111
Tanzania|1b9bd4|111111
Ethiopia|0a8a45|fcdd09
Rwanda|19a0dc|fad201
Sudan|d21c2c|ffffff
Mali|fcd116|0a8a3a
Italy|1660b8|ffffff
Denmark|d0142c|ffffff
Poland|f8f8f8|dc143c
Wales|d5202c|ffffff
Ukraine|fedd0a|1059b0
Serbia|c8202e|ffffff
Greece|f9f9f9|0d5eaf
Chile|d52b1e|1238a0
Peru|f9f9f9|d8152a`;
const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ø/g, "o").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const NATION_PAGE: Record<string, string> = { "United States": "United States men's national soccer team", Canada: "Canada men's national soccer team", Australia: "Australia men's national soccer team", "South Africa": "South Africa men's national soccer team", "New Zealand": "New Zealand men's national football team", Sweden: "Sweden men's national football team" };
export const TEAMS: Team[] = [
  ...clubs.split("\n").map((l) => { const [name, page, a, b] = l.split("|"); return { id: slug(name), name, page, colours: [`#${a}`, `#${b}`] as [string, string], nation: false }; }),
  ...nations.split("\n").map((l) => { const [name, a, b] = l.split("|"); return { id: `${slug(name)}-national`, name, page: NATION_PAGE[name] ?? `${name} national football team`, colours: [`#${a}`, `#${b}`] as [string, string], nation: true }; }),
];
export const team = (id: string) => TEAMS.find((t) => t.id === id);
const names = (from: number, n: number) => TEAMS.slice(from, from + n).map((t) => t.id);
const NATIONS = clubs.split("\n").length;
const pick = (s: string) => s.split("|").map((n) => { const t = TEAMS.find((x) => !x.nation && x.name === n); if (!t) throw new Error(`no team ${n}`); return t.id; });
export type Kind = "league" | "champions" | "world";
export interface Competition { id: string; name: string; kind: Kind; teams: string[] }
export const COMPETITIONS: Competition[] = [
  { id: "champions", name: "Champions Cup", kind: "champions", teams: pick("Paris Saint-Germain|Bayern Munich|Real Madrid|Liverpool|Inter Milan|Manchester City|Arsenal|Barcelona|Atlético Madrid|Borussia Dortmund|Roma|Sporting CP|Aston Villa|Porto|Manchester United|Club Brugge|Real Betis|PSV Eindhoven|Feyenoord|Lille|Bodø/Glimt|Napoli|RB Leipzig|Villarreal|Fenerbahçe|Shakhtar Donetsk|Galatasaray|Slavia Prague|Slovan Bratislava|Stuttgart|AEK Athens|LASK|Como|Lens|Viking|Sabah") },
  { id: "england", name: "English League", kind: "league", teams: names(0, 20) },
  { id: "spain", name: "Spanish League", kind: "league", teams: names(20, 20) },
  { id: "germany", name: "German League", kind: "league", teams: names(40, 18) },
  { id: "italy", name: "Italian League", kind: "league", teams: names(58, 20) },
  { id: "world", name: "World Cup", kind: "world", teams: names(NATIONS, 48) },
];
/** How teams are grouped when choosing one. */
export const TEAM_GROUPS = [
  { name: "England", teams: names(0, 20) }, { name: "Spain", teams: names(20, 20) }, { name: "Germany", teams: names(40, 18) }, { name: "Italy", teams: names(58, 20) },
  { name: "Other clubs", teams: names(78, NATIONS - 78) }, { name: "Countries", teams: names(NATIONS, TEAMS.length - NATIONS) },
];
const lum = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const far = (a: string, b: string) => { const x = lum(a), y = lum(b); return Math.abs(x[0] - y[0]) * 0.9 + Math.abs(x[1] - y[1]) * 1.2 + Math.abs(x[2] - y[2]) * 0.7; };
export interface Kit { shirt: string; trim: string }
/** Home shirts for both teams, unless the colours are too close. Then the away team changes. */
export function kits(home: string, away: string): [Kit, Kit] {
  const h = team(home)!.colours, a = team(away)!.colours;
  const options: Kit[] = [{ shirt: a[0], trim: a[1] }, { shirt: a[1], trim: a[0] }, { shirt: "#f7f7f7", trim: "#16142b" }, { shirt: "#16142b", trim: "#ffd447" }];
  return [{ shirt: h[0], trim: h[1] }, options.find((o) => far(o.shirt, h[0]) > 190) ?? options.reduce((x, y) => (far(y.shirt, h[0]) > far(x.shirt, h[0]) ? y : x))];
}
