// Auth provider port (ADR 0004). The stand-in is for tests and dev; the Google adapter is parked until credentials exist.
import type { Env } from "../../env";

export interface Identity { email: string; emailVerified: boolean }

export interface AuthProvider {
  /** URL to send the browser to (state + PKCE challenge included). */
  authorizeUrl(p: { state: string; codeChallenge: string; redirectUri: string }): string;
  /** Exchange the callback code for a verified identity, or null when it cannot be verified. */
  complete(p: { code: string; codeVerifier: string; redirectUri: string }): Promise<Identity | null>;
}

/** Controls what the stand-in provider returns; tests set `signedInAs`. */
export const standinAuth: { signedInAs: string | null } = { signedInAs: null };

export const standinProvider: AuthProvider = {
  authorizeUrl: ({ state, redirectUri }) => `${redirectUri}?code=standin&state=${encodeURIComponent(state)}`,
  async complete() {
    return standinAuth.signedInAs ? { email: standinAuth.signedInAs, emailVerified: true } : null;
  },
};

/**
 * Real Google OIDC adapter skeleton. PARKED: not wired until GOOGLE_CLIENT_ID/SECRET exist and the
 * ID-token verification (JWKS signature, aud, iss, exp, email_verified) is written and tested.
 */
export function googleProvider(env: Env): AuthProvider {
  const clientId = env.GOOGLE_CLIENT_ID;
  return {
    authorizeUrl({ state, codeChallenge, redirectUri }) {
      const q = new URLSearchParams({
        client_id: clientId ?? "", redirect_uri: redirectUri, response_type: "code", scope: "openid email",
        state, code_challenge: codeChallenge, code_challenge_method: "S256", prompt: "select_account",
      });
      return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
    },
    async complete() {
      return null; // TODO(parked): token exchange + ID token verification; denies until implemented
    },
  };
}

export function selectProvider(env: Env): AuthProvider | null {
  if (env.AUTH_PROVIDER === "standin" && (env.ENVIRONMENT === "development" || env.ENVIRONMENT === "test")) return standinProvider;
  if (env.AUTH_PROVIDER === "google" && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) return googleProvider(env);
  return null; // unset or missing secrets: sign-in unavailable (fail closed)
}
