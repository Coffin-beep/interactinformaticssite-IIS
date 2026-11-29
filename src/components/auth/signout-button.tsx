"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { LoaderCircle, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SignOutButtonProps {
  compact?: boolean;
}

export function SignOutButton({ compact = false }: SignOutButtonProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function exit() {
    if (pending) return;
    setPending(true);
    try {
      await signOut({ callbackUrl: "/", redirect: false });
      router.replace("/");
      router.refresh();
    } catch {
      setPending(false);
    }
  }

  return (
    <Button type="button" variant="ghost" size={compact ? "sm" : "md"} onClick={exit} disabled={pending}>
      {pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <LogOut aria-hidden="true" className="size-4" />}
      {pending ? "Выходим…" : "Выйти"}
    </Button>
  );
}
