import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HomeworkDetailClient } from "@/components/homework/homework-detail-client";
import { getAuthenticatedUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Домашнее задание" };

type HomeworkPageProps = { params: Promise<{ id: string }> };

export default async function HomeworkDetailPage({ params }: HomeworkPageProps) {
  const [{ id }, user] = await Promise.all([params, getAuthenticatedUser()]);
  if (!user) redirect(`/auth/signin?callbackUrl=${encodeURIComponent(`/homework/${id}`)}`);
  return <HomeworkDetailClient homeworkId={id} />;
}
