import { getIronSession } from "iron-session";
import { cookies } from "next/headers";
import { buildScenario } from "@/lib/domain/fixtures";
import type { DemoState } from "@/lib/domain/types";

interface SessionData {
  state?: DemoState;
}

function password(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be set (32+ characters)");
  return secret;
}

/** Demo state lives in a sealed, httpOnly cookie: no server storage, survives refresh and cold starts. */
export async function getDemoSession() {
  const session = await getIronSession<SessionData>(await cookies(), {
    password: password(),
    cookieName: "yusr_demo",
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24,
    },
  });

  return {
    state: session.state ?? buildScenario("empty"),
    async save(state: DemoState) {
      session.state = state;
      await session.save();
    },
  };
}
