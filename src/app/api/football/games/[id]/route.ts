import { z } from "zod";
import { api } from "@/lib/server/http";
import { limit } from "@/lib/server/auth";
import { claim, joinGame, leaveGame, report, setLine, viewGame } from "@/lib/server/football";
import { form, line, team } from "../../schemas";
export const maxDuration = 60;
const S = z.discriminatedUnion("action", [
  z.object({ action: z.literal("join"), team, form, line }), z.object({ action: z.literal("line"), form, line }),
  z.object({ action: z.literal("leave") }), z.object({ action: z.literal("claim") }),
  z.object({ action: z.literal("report"), logs: z.tuple([z.string().max(200000), z.string().max(200000)]), speed: z.object({ fps: z.number(), ratio: z.number(), waited: z.number() }).partial().optional() }),
]);
export const GET = api(async (c) => viewGame(c.params.id, c.user), { auth: "none" });
export const POST = api(async (c) => {
  const b = await c.body(S), id = c.params.id;
  if (b.action === "join") await joinGame(c.user, id, b);
  else if (b.action === "line") await setLine(c.user, id, b);
  else if (b.action === "leave") await leaveGame(c.user, id);
  else if (b.action === "claim") await claim(c.user, id);
  else { await limit(`report:${c.user.id}`, 60, 3600); await report(c.user, id, b.logs, b.speed); }
  return viewGame(id, c.user);
}, { maxBody: 450000 });
