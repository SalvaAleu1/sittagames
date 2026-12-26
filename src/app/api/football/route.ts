import { after } from "next/server";
import { api } from "@/lib/server/http";
import { listCups, listGames, myCampaigns } from "@/lib/server/football";
import { refreshStale } from "@/lib/server/squads";
export const maxDuration = 60;
let busy = false;
/** Everything on the football page. Also uses the visit to refresh a few of the oldest squads. */
export const GET = api(async (c) => {
  if (!busy) after(async () => { busy = true; try { await refreshStale(12); } catch (e) { console.error("squads", e); } finally { busy = false; } });
  const [games, cups, campaigns] = await Promise.all([listGames(), listCups(c.user?.id), c.user ? myCampaigns(c.user.id) : []]);
  return { games, cups, campaigns };
}, { auth: "none" });
