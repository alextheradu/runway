import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { authorizeUrl } from "@/lib/auth/hca";
import { nextCookie, oauthCookiePath, safeNext, stateCookie } from "@/lib/auth/safeNext";
import { signIn } from "@/lib/auth/signIn";
import { developmentUser, useDevelopmentLogin } from "@/lib/env";

export async function GET(request: NextRequest) {
  const next = safeNext(request.nextUrl.searchParams.get("next"));

  if (useDevelopmentLogin) {
    const as = request.nextUrl.searchParams.get("as")?.trim().toLowerCase();
    const profile = as ? { hcaId: `dev:${as}`, email: as, name: as.split("@")[0] } : developmentUser;
    await signIn({ ...profile, slackId: null }, request.headers.get("user-agent"));
    return NextResponse.redirect(new URL(next, request.url));
  }

  const state = randomBytes(24).toString("base64url");
  const store = await cookies();
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: oauthCookiePath,
    maxAge: 600,
  };
  store.set(stateCookie, state, options);
  store.set(nextCookie, next, options);
  return NextResponse.redirect(authorizeUrl(state), { headers: { "Cache-Control": "no-store" } });
}

