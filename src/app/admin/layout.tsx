import type { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { getAuthenticatedUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/auth/signin?callbackUrl=%2Fadmin");
  if (user.role !== UserRole.ADMIN) notFound();
  return children;
}
