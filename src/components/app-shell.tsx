"use client";

import { useState, ReactNode } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  LogOut,
  ChevronRight,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  LayoutTemplate,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { TooltipProvider } from "@/components/ui/tooltip";

// ──────────────────────────────────────────────────────────────────────────────
// Nav config
// ──────────────────────────────────────────────────────────────────────────────
type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  exact?: boolean;
};

const navItems: NavItem[] = [
  {
    href: "/dashboard",
    label: "Home",
    icon: <LayoutDashboard size={16} />,
    exact: true,
  },
  {
    href: "/products",
    label: "Products",
    icon: <Package size={16} />,
  },
  {
    href: "/design-templates",
    label: "Design Templates",
    icon: <LayoutTemplate size={16} />,
  },
];

// ──────────────────────────────────────────────────────────────────────────────
// NavLink
// ──────────────────────────────────────────────────────────────────────────────
function NavLink({ item, isCollapsed }: { item: NavItem, isCollapsed: boolean }) {
  const pathname = usePathname();
  const isActive = item.exact
    ? pathname === item.href
    : pathname.startsWith(item.href);

  return (
    <Link
      href={item.href}
      className={cn(
        "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
        isActive
          ? "bg-[var(--sidebar-accent)] text-white"
          : "text-[#8c9db5] hover:bg-[var(--sidebar-accent)] hover:text-white",
        isCollapsed && "justify-center px-0"
      )}
      title={isCollapsed ? item.label : undefined}
    >
      <div className="shrink-0">{item.icon}</div>
      {!isCollapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Sidebar
// ──────────────────────────────────────────────────────────────────────────────
function Sidebar() {
  const { logout } = useAuth();
  const router = useRouter();
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <aside
      className={cn(
        "flex flex-col shrink-0 bg-[var(--sidebar)] border-r border-[var(--sidebar-border)] h-full transition-all duration-300",
        isCollapsed ? "w-[68px]" : "w-[220px]"
      )}
    >
      {/* Logo */}
      <div className={cn(
        "flex items-center h-14 border-b border-[var(--sidebar-border)] px-5",
        isCollapsed ? "justify-center px-0" : "gap-2.5"
      )}>
        <div className="size-7 shrink-0 rounded-md bg-[var(--primary)] flex items-center justify-center">
          <Layers size={14} className="text-white" />
        </div>
        {!isCollapsed && (
          <span className="text-white text-sm font-semibold tracking-tight truncate">
            3DConfig Admin
          </span>
        )}
      </div>

      {/* Nav */}
      <nav className="flex flex-1 flex-col gap-1 p-3">
        {navItems.map((item) => (
          <NavLink key={item.href} item={item} isCollapsed={isCollapsed} />
        ))}
      </nav>

      {/* Bottom */}
      <div className="p-3 border-t border-[var(--sidebar-border)] flex flex-col gap-1">
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className={cn(
            "flex w-full items-center gap-3 rounded-md px-3 py-2 text-[#8c9db5] hover:bg-[var(--sidebar-accent)] hover:text-white text-sm font-medium transition-colors",
            isCollapsed && "justify-center px-0"
          )}
          title={isCollapsed ? "Expand Sidebar" : undefined}
        >
          <div className="shrink-0">
            {isCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </div>
          {!isCollapsed && <span className="truncate">Collapse</span>}
        </button>

        <button
          onClick={() => {
            logout();
            router.push("/login");
          }}
          className={cn(
            "flex w-full items-center gap-3 rounded-md px-3 py-2 text-[#8c9db5] hover:bg-[var(--sidebar-accent)] hover:text-white text-sm font-medium transition-colors",
            isCollapsed && "justify-center px-0"
          )}
          title={isCollapsed ? "Sign Out" : undefined}
        >
          <div className="shrink-0"><LogOut size={16} /></div>
          {!isCollapsed && <span className="truncate">Sign Out</span>}
        </button>
      </div>
    </aside>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// TopBar
// ──────────────────────────────────────────────────────────────────────────────
function TopBar() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);

  return (
    <header className="flex items-center h-14 px-6 bg-card border-b border-border shrink-0">
      <nav className="flex items-center gap-1 text-sm">
        {segments.map((seg, i) => {
          const isLast = i === segments.length - 1;
          // Skip UUIDs in breadcrumb display
          const isUuid =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
              seg
            );
          const label = isUuid ? "Detail" : seg.replace(/-/g, " ");

          return (
            <span key={i} className="flex items-center gap-1">
              {i > 0 && (
                <ChevronRight
                  size={14}
                  className="text-muted-foreground"
                />
              )}
              <span
                className={
                  isLast
                    ? "font-semibold text-foreground capitalize"
                    : "text-muted-foreground capitalize"
                }
              >
                {label}
              </span>
            </span>
          );
        })}
      </nav>
    </header>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// AppShell — wraps any authenticated page with sidebar + topbar
// ──────────────────────────────────────────────────────────────────────────────
export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <TooltipProvider>
      <div className="flex h-screen w-full overflow-hidden bg-background">
        <Sidebar />
        <div className="flex-1 flex flex-col overflow-hidden">
          <TopBar />
          <main className="flex-1 overflow-y-auto p-6">{children}</main>
        </div>
      </div>
    </TooltipProvider>
  );
}
