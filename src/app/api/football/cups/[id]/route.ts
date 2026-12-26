import { z } from "zod";
import { api } from "@/lib/server/http";
import { joinCup, leaveCup, viewCup } from "@/lib/server/football";
import { team } from "../../schemas";
export const GET = api(async (c) => viewCup(c.params.id, c.user?.id), { auth: "none" });
export const POST = api(async (c) => {
  const b = await c.body(z.discriminatedUnion("action", [z.object({ action: z.literal("join"), team }), z.object({ action: z.literal("leave") })]));
  if (b.action === "join") await joinCup(c.user, c.params.id, b.team); else await leaveCup(c.user, c.params.id);
  return viewCup(c.params.id, c.user.id);
});
