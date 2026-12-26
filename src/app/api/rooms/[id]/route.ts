import { z } from "zod";
import { api } from "@/lib/server/http";
import { joinRoom, leaveRoom, setReady, startRoom, viewRoom } from "@/lib/server/rooms";
export const GET = api(async (c) => viewRoom(c.params.id, c.user), { auth: "none" });
export const POST = api(async (c) => {
  const { action } = await c.body(z.object({ action: z.enum(["join", "leave", "ready", "unready", "start"]) })), id = c.params.id;
  if (action === "join") await joinRoom(c.user, id);
  else if (action === "leave") await leaveRoom(c.user, id);
  else if (action === "start") await startRoom(c.user, id);
  else await setReady(c.user, id, action === "ready");
  return viewRoom(id, c.user);
});
