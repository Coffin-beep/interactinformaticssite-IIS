import type { NextAuthOptions } from "next-auth";

type AuthCookieConfig = Pick<Required<NonNullable<NextAuthOptions["cookies"]>>, "sessionToken" | "callbackUrl" | "csrfToken">;

export interface AuthCookieSettings {
  secure: boolean;
  partitioned: boolean;
}

export function getAuthCookieSettings(
  nodeEnv = process.env.NODE_ENV,
  nextAuthUrl = process.env.NEXTAUTH_URL,
  partitionedCookies = process.env.AUTH_PARTITIONED_COOKIES,
  e2bSandbox = process.env.E2B_SANDBOX,
): AuthCookieSettings {
  const isHttpsUrl = nextAuthUrl?.trim().toLowerCase().startsWith("https://") === true;
  const partitioned = partitionedCookies === "true" || e2bSandbox === "true";

  return {
    secure: nodeEnv === "production" || isHttpsUrl || partitioned,
    partitioned,
  };
}

export function shouldUseSecureAuthCookies(
  nodeEnv = process.env.NODE_ENV,
  nextAuthUrl = process.env.NEXTAUTH_URL,
  partitionedCookies = process.env.AUTH_PARTITIONED_COOKIES,
  e2bSandbox = process.env.E2B_SANDBOX,
): boolean {
  return getAuthCookieSettings(nodeEnv, nextAuthUrl, partitionedCookies, e2bSandbox).secure;
}

export function createAuthCookies(useSecureCookies: boolean, usePartitionedCookies = false): AuthCookieConfig {
  const sameSite: "lax" | "none" = useSecureCookies ? "none" : "lax";
  const authCookiePrefix = useSecureCookies ? "__Secure-" : "";
  const csrfCookiePrefix = useSecureCookies ? "__Host-" : "";
  const partitionedCookieOptions = useSecureCookies && usePartitionedCookies ? { partitioned: true } : {};

  return {
    sessionToken: {
      name: `${authCookiePrefix}next-auth.session-token`,
      options: {
        httpOnly: true,
        sameSite,
        path: "/",
        secure: useSecureCookies,
        ...partitionedCookieOptions,
      },
    },
    callbackUrl: {
      name: `${authCookiePrefix}next-auth.callback-url`,
      options: {
        sameSite,
        path: "/",
        secure: useSecureCookies,
        ...partitionedCookieOptions,
      },
    },
    csrfToken: {
      name: `${csrfCookiePrefix}next-auth.csrf-token`,
      options: {
        httpOnly: true,
        sameSite,
        path: "/",
        secure: useSecureCookies,
        ...partitionedCookieOptions,
      },
    },
  };
}
