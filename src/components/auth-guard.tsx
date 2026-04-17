"use client";

import { useAuth } from "@/contexts/auth-context";
import { useRouter } from "next/navigation";
import { useEffect, useState, ReactNode } from "react";
import { Loader2 } from "lucide-react";

export default function AuthGuard({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const router = useRouter();
  // Wait one tick for token to hydrate from localStorage
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setChecked(true);
    const stored =
      typeof window !== "undefined"
        ? localStorage.getItem("authToken")
        : null;
    if (!stored) {
      router.replace("/login");
    }
  }, [router]);

  // If we have a token, render immediately
  if (token) return <>{children}</>;

  // Still hydrating
  if (!checked) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <Loader2 size={24} className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Checked, no token — redirect is happening, show nothing
  return null;
}
