import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth/signin-form";
import { getAuthenticatedUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Вход" };

function safeCallbackUrl(value: string | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/dashboard";
  try {
    const base = "https://local.invalid";
    const candidate = new URL(value, base);
    if (candidate.origin !== base || candidate.pathname.startsWith("/auth/signin")) return "/dashboard";
    return `${candidate.pathname}${candidate.search}${candidate.hash}`;
  } catch {
    return "/dashboard";
  }
}

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string | string[]; registered?: string | string[] }> }) {
  const [user, query] = await Promise.all([getAuthenticatedUser(), searchParams]);
  if (user) redirect("/dashboard");
  const callbackUrl = Array.isArray(query.callbackUrl) ? query.callbackUrl[0] : query.callbackUrl;
  const registered = Array.isArray(query.registered) ? query.registered.includes("1") : query.registered === "1";
  return <SignInForm callbackUrl={safeCallbackUrl(callbackUrl)} registered={registered} />;
}
