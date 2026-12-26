import { z } from "zod";
import { api } from "@/lib/server/http";
import { act, render, seatOf } from "@/lib/server/matches";
const S = z.object({ type: z.enum(["roll", "move", "play", "draw"]), token: z.number().int().min(0).max(3).optional(), tile: z.number().int().min(0).max(27).optional(), end: z.enum(["l", "r"]).optional(), seq: z.number().int().min(0) });
export const POST = api(async (c) => { const b = await c.body(S); const m = await act(c.user.id, c.params.id, b); return render(m, seatOf(m, c.user.id), b.seq); });
