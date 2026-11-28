"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { LoaderCircle, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SignOutButtonProps {
  compact?: boolean;
}

export function SignOutButton({ compact = false }: SignOutButtonProps) {
  const [pending, setPending] = useState(false);

  async function exit() {
    if (pending) return;
    setPending(true);
    await signOut({ callbackUrl: "/" });
  }

  return (
    <Button type="button" variant="ghost" size={compact ? "sm" : "md"} onClick={exit} disabled={pending}>
      {pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <LogOut aria-hidden="true" className="size-4" />}
      {pending ? "Выходим…" : "Выйти"}
    </Button>
  );
}
