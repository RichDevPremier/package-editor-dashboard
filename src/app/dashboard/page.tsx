"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Product, ProductStatus } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Package,
  CheckCircle2,
  Clock,
  Archive,
  ArrowRight,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";

function StatCard({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div className="bg-card rounded-lg border border-border p-5 shadow-sm">
      <div className={cn("size-9 rounded-md flex items-center justify-center mb-3", color)}>
        {icon}
      </div>
      <p className="text-2xl font-bold text-foreground">{value}</p>
      <p className="text-sm text-muted-foreground mt-0.5">{label}</p>
    </div>
  );
}

export default function DashboardHomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/products")
      .then(setProducts)
      .catch(() => toast.error("Failed to fetch dashboard data."))
      .finally(() => setLoading(false));
  }, []);

  const published = products.filter((p) => p.status === ProductStatus.PUBLISHED).length;
  const draft = products.filter((p) => p.status === ProductStatus.DRAFT).length;
  const archived = products.filter((p) => p.status === ProductStatus.ARCHIVED).length;
  const recent = [...products].slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Overview of your 3D product catalog
          </p>
        </div>
        <Button
          asChild
          size="sm"
          className="bg-[var(--primary)] hover:bg-[#006e52] text-white"
        >
          <Link href="/products/new">
            <Plus size={14} className="mr-1.5" />
            Add product
          </Link>
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-card rounded-lg border border-border p-5">
              <Skeleton className="size-9 rounded-md mb-3" />
              <Skeleton className="h-7 w-16 mb-1" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))
        ) : (
          <>
            <StatCard icon={<Package size={18} className="text-blue-600" />} label="Total Products" value={products.length} color="bg-blue-50" />
            <StatCard icon={<CheckCircle2 size={18} className="text-emerald-600" />} label="Published" value={published} color="bg-emerald-50" />
            <StatCard icon={<Clock size={18} className="text-amber-600" />} label="Draft" value={draft} color="bg-amber-50" />
            <StatCard icon={<Archive size={18} className="text-gray-500" />} label="Archived" value={archived} color="bg-gray-100" />
          </>
        )}
      </div>

      {/* Recent products */}
      <div className="bg-card rounded-lg border border-border shadow-sm">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground">Recent Products</h2>
          <Button variant="ghost" size="sm" asChild className="text-[var(--primary)] hover:text-[var(--primary)] text-xs">
            <Link href="/products">
              View all <ArrowRight size={12} className="ml-1" />
            </Link>
          </Button>
        </div>

        {loading ? (
          <div className="p-4 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="size-8 rounded-md" />
                <div className="flex-1 space-y-1">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-24" />
                </div>
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
            ))}
          </div>
        ) : recent.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground gap-2">
            <Package size={28} className="opacity-30" />
            <p className="text-sm">No products yet</p>
            <Button asChild size="sm" variant="outline" className="mt-1">
              <Link href="/products/new">Add your first product</Link>
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {recent.map((product) => (
              <Link
                key={product.id}
                href={`/products/${product.id}`}
                className="flex items-center gap-3 px-5 py-3 hover:bg-muted/20 transition-colors"
              >
                <div className="size-8 rounded-md border border-border bg-muted flex items-center justify-center overflow-hidden shrink-0">
                  {product.thumbnailUrl ? (
                    <img src={product.thumbnailUrl} alt={product.name} className="size-full object-cover" />
                  ) : (
                    <Package size={14} className="text-muted-foreground" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{product.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(product.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                  </p>
                </div>
                <Badge
                  className={cn(
                    "text-xs shrink-0",
                    product.status === ProductStatus.PUBLISHED && "bg-emerald-100 text-emerald-700 hover:bg-emerald-100",
                    product.status === ProductStatus.DRAFT && "bg-amber-100 text-amber-700 hover:bg-amber-100",
                    product.status === ProductStatus.ARCHIVED && "text-muted-foreground"
                  )}
                  variant="secondary"
                >
                  {product.status}
                </Badge>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
