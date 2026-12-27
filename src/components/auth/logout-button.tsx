"use client";

import { signOutAndClearCache } from "@/lib/client-cache";
import { Button } from "@/components/ui/button";

export function LogoutButton({ label }: { label: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => void signOutAndClearCache()}
    >
      {label}
    </Button>
  );
}
