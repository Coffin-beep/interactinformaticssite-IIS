import type { Metadata } from "next";
import { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { HomeworkCreateForm } from "@/components/homework/homework-create-form";
import { getAuthenticatedUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Создать домашнее задание" };

export default async function HomeworkCreatePage() {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/auth/signin?callbackUrl=%2Fhomework%2Fcreate");
  if (user.role !== UserRole.TEACHER && user.role !== UserRole.ADMIN) redirect("/homework");
  return <main id="main-content"><HomeworkCreateForm /></main>;
}
