import "server-only";
import { appUrl, requireEnv } from "../env";

const issuer = "https://auth.hackclub.com";
const scopes = "openid profile email slack_id";

export type HcaClaims = {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  nickname?: string;
  slack_id?: string;
};

const redirectUri = () => `${appUrl()}/auth/callback`;

export function authorizeUrl(state: string) {
  const url = new URL("/oauth/authorize", issuer);
  url.search = new URLSearchParams({
    client_id: requireEnv("HCA_CLIENT_ID"),
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: scopes,
    state,
  }).toString();
  return url;
}

export async function exchangeCode(code: string): Promise<string> {
  const response = await fetch(`${issuer}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_id: requireEnv("HCA_CLIENT_ID"),
      client_secret: requireEnv("HCA_CLIENT_SECRET"),
      redirect_uri: redirectUri(),
      code,
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`HCA token exchange failed: ${response.status} ${await response.text()}`);
  const body = (await response.json()) as { access_token?: string };
  if (!body.access_token) throw new Error("HCA token response had no access_token");
  return body.access_token;
}

export async function fetchClaims(accessToken: string): Promise<HcaClaims> {
  const response = await fetch(`${issuer}/oauth/userinfo`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`HCA userinfo failed: ${response.status} ${await response.text()}`);
  const claims = (await response.json()) as HcaClaims;
  if (!claims.sub) throw new Error("HCA userinfo had no sub");
  return claims;
}

export const isVerifiedEmail = (email: string | undefined, verified: boolean | undefined): email is string =>
  !!email && verified !== false;
