import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AppError, dbUrl } from "./db";
import { SESSION_DAYS, userFromToken, type Origin, type User } from "./auth";

const SESSION = "sitta_session", DEVICE = "sitta_device";
export interface Ctx<P = Record<string, string>> { req: NextRequest; params: P; user: User; origin: Origin; token?: string; body: <S extends z.ZodType>(schema: S) => Promise<z.infer<S>>; }
type Result = { json?: unknown; session?: string | null } | object;

export const withSession = (json: object, session: string | null) => ({ __session: session, json });

/** Wraps an API handler with sign-in, same-origin and error handling. */
export function api(handler: (c: Ctx<any>) => Promise<Result>, opts: { auth?: "player" | "admin" | "none"; maxBody?: number } = {}) {
  return async (req: NextRequest, { params }: { params: Promise<any> }) => {
    const auth = opts.auth ?? "player";
    const knownDevice = req.cookies.get(DEVICE)?.value;
    const device = knownDevice && /^[0-9a-f-]{36}$/.test(knownDevice) ? knownDevice : randomUUID();
    const headers = { "Cache-Control": "no-store" };
    try {
      if (req.method !== "GET") {
        const from = req.headers.get("origin");
        const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
        if (!from || new URL(from).host !== host) throw new AppError(403, "This request came from another site.");
      }
      const token = req.cookies.get(SESSION)?.value;
      const user = token && dbUrl() ? await userFromToken(token) : null;
      if (auth !== "none" && !user) throw new AppError(401, "Log in to continue.", "login");
      if (auth === "admin" && user!.role !== "admin") throw new AppError(404, "Not found.");
      const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
      const out: any = await handler({
        req, params: await params, user: user as User, token, origin: { ip, device },
        body: async (schema) => {
          const text = await req.text();
          if (text.length > (opts.maxBody ?? 10000)) throw new AppError(413, "Request is too large.");
          let data; try { data = JSON.parse(text || "{}"); } catch { throw new AppError(400, "Request is not valid."); }
          const p = schema.safeParse(data);
          if (!p.success) throw new AppError(400, p.error.issues[0]?.message ?? "Request is not valid.");
          return p.data as any;
        },
      });
      if (out instanceof Response) return out;
      const hasSession = out && "__session" in out;
      const res = NextResponse.json(hasSession ? out.json : out, { headers });
      const cookie = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production" && !process.env.INSECURE_COOKIES, path: "/" };
      if (hasSession) res.cookies.set(SESSION, out.__session ?? "", { ...cookie, maxAge: out.__session ? SESSION_DAYS * 86400 : 0 });
      if (device !== knownDevice) res.cookies.set(DEVICE, device, { ...cookie, maxAge: 400 * 86400 });
      return res;
    } catch (e: any) {
      if (e instanceof AppError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status, headers });
      if (e?.code === "22P02") return NextResponse.json({ error: "Not found." }, { status: 404, headers });
      console.error(req.method, req.nextUrl.pathname, e);
      return NextResponse.json({ error: "Something went wrong on our side. Try again." }, { status: 500, headers });
    }
  };
}
export const username = z.string("Enter a username.").trim().regex(/^[A-Za-z0-9_]{3,16}$/, "Usernames are 3 to 16 letters, numbers or underscores.");
export const password = z.string("Enter a password.").min(8, "Use at least 8 characters for the password.").max(200, "That password is too long.");
export const mode = z.enum(["quick", "classic"], "Choose Quick or Classic.");
