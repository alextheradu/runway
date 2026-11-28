import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { exchangeCode, fetchClaims, isVerifiedEmail } from "@/lib/auth/hca";
import { nextCookie, oauthCookiePath, safeNext, stateCookie } from "@/lib/auth/safeNext";
import { signIn } from "@/lib/auth/signIn";
import { appUrl } from "@/lib/env";

const fail = (reason: string) => NextResponse.redirect(new URL(`/auth/error?reason=${reason}`, appUrl()));

function sameState(expected: string | undefined, actual: string | null) {
  if (!expected || !actual) return false;
  const left = Buffer.from(expected);
  const right = Buffer.from(actual);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const store = await cookies();
  const expected = store.get(stateCookie)?.value;
  const next = safeNext(store.get(nextCookie)?.value);
  store.delete({ name: stateCookie, path: oauthCookiePath });
  store.delete({ name: nextCookie, path: oauthCookiePath });

  if (params.get("error")) return fail("denied");
  const code = params.get("code");
  if (!code || !sameState(expected, params.get("state"))) return fail("state");

  let claims;
  try {
    claims = await fetchClaims(await exchangeCode(code));
  } catch (error) {
    console.error(error);
    return fail("hca");
  }

  if (!isVerifiedEmail(claims.email, claims.email_verified)) return fail("unverified");

  await signIn(
    {
      hcaId: claims.sub,
      email: claims.email,
      name: claims.name ?? claims.nickname ?? null,
      slackId: claims.slack_id ?? null,
    },
    request.headers.get("user-agent"),
  );
  return NextResponse.redirect(new URL(next, appUrl()));
}
