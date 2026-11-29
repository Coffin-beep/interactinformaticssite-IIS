import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth/signup-form";
import { getAuthenticatedUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Регистрация" };

export default async function SignUpPage() {
  const user = await getAuthenticatedUser();
  if (user) redirect("/dashboard");
  return <SignUpForm databaseConfigured={Boolean(process.env.DATABASE_URL?.trim())} />;
}
