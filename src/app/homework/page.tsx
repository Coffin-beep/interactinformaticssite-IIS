import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HomeworkList } from "@/components/homework/homework-list";
import { getAuthenticatedUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Домашние задания",
  description: "Домашние задания, сроки и прогресс по подготовке к ЕГЭ по информатике.",
};

export default async function HomeworkPage() {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/auth/signin?callbackUrl=%2Fhomework");
  return <main id="main-content"><HomeworkList role={user.role} /></main>;
}
