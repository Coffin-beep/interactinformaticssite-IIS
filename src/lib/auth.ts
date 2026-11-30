import bcrypt from "bcryptjs";
import type { UserRole } from "@prisma/client";
import { getServerSession, type NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { z } from "zod";
import { findAuthUserByEmail, findAuthUserById } from "@/lib/auth/user-store";
import { BCRYPT_MAX_PASSWORD_BYTES, isWithinBcryptPasswordLimit } from "@/lib/auth/password-policy";
import { resolveNextAuthSecret } from "@/lib/auth/secret";
import { createAuthCookies, getAuthCookieSettings } from "@/lib/auth/cookies";
import { configurePreviewAuthOrigin } from "@/lib/auth/origin";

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

configurePreviewAuthOrigin();

// HTTPS deployments use Secure cookies. Arena/E2B HTTPS previews automatically use
// partitioned cookies; other embedded HTTPS previews can opt in through the env flag.
const authCookieSettings = getAuthCookieSettings();

export const authOptions: NextAuthOptions = {
  secret: resolveNextAuthSecret(),
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  cookies: createAuthCookies(authCookieSettings.secure, authCookieSettings.partitioned),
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
