import bcrypt from "bcryptjs";
import type { UserRole } from "@prisma/client";
import { getServerSession, type NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { z } from "zod";
import { findAuthUserByEmail, findAuthUserById } from "@/lib/auth/user-store";
import { BCRYPT_MAX_PASSWORD_BYTES, isWithinBcryptPasswordLimit } from "@/lib/auth/password-policy";

// NextAuth includes csrfToken, callbackUrl, and json in the credentials callback body.
// Zod strips those protocol fields while validating only the credentials we use.
const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(BCRYPT_MAX_PASSWORD_BYTES),
});

export async function authorizeCredentials(credentials: unknown) {
  const parsed = credentialsSchema.safeParse(credentials);
  if (!parsed.success) return null;
  if (!isWithinBcryptPasswordLimit(parsed.data.password)) return null;

  const email = parsed.data.email.toLocaleLowerCase("en-US");
  const user = await findAuthUserByEmail(email);
  if (!user?.passwordHash) return null;

  const passwordMatches = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!passwordMatches) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
    role: user.role,
  };
}

const useSecureAuthCookies = process.env.NODE_ENV === "production";
const authCookieSameSite: "lax" | "none" = useSecureAuthCookies ? "none" : "lax";
const authCookiePrefix = useSecureAuthCookies ? "__Secure-" : "";
const csrfCookiePrefix = useSecureAuthCookies ? "__Host-" : "";
// Partition cookies in HTTPS previews so embedded sign-in works when browsers block
// unpartitioned third-party cookies. The `cookie` serializer supports this attribute.
const partitionedCookieOptions = useSecureAuthCookies ? { partitioned: true } : {};

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET?.trim() || undefined,
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  cookies: {
    sessionToken: {
      name: `${authCookiePrefix}next-auth.session-token`,
      options: { httpOnly: true, sameSite: authCookieSameSite, path: "/", secure: useSecureAuthCookies, ...partitionedCookieOptions },
    },
    callbackUrl: {
      name: `${authCookiePrefix}next-auth.callback-url`,
      options: { sameSite: authCookieSameSite, path: "/", secure: useSecureAuthCookies, ...partitionedCookieOptions },
    },
    csrfToken: {
      name: `${csrfCookiePrefix}next-auth.csrf-token`,
      options: { httpOnly: true, sameSite: authCookieSameSite, path: "/", secure: useSecureAuthCookies, ...partitionedCookieOptions },
    },
  },
  pages: {
    signIn: "/auth/signin",
    signOut: "/auth/signout",
    error: "/auth/error",
  },
  providers: [
    CredentialsProvider({
      name: "Email и пароль",
      credentials: {
        email: { label: "Email", type: "email", placeholder: "name@example.com" },
        password: { label: "Пароль", type: "password" },
      },
      authorize: authorizeCredentials,
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.role = token.role ?? "STUDENT";
      }
      return session;
    },
  },
};

export async function getAuthenticatedUser() {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return null;

  return findAuthUserById(userId);
}

export function hasRole(role: UserRole, allowed: UserRole[]): boolean {
  return allowed.includes(role);
}
