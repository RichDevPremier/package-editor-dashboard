import { ReactNode } from "react";
import AuthGuard from "@/components/auth-guard";

export default function ProductsLayout({ children }: { children: ReactNode }) {
  // AppShell is now applied per-page, so /products/[id] can be full-screen
  return <AuthGuard>{children}</AuthGuard>;
}
