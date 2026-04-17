"use client";
import AppShell from "@/components/app-shell";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Product, ProductStatus } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Plus,
  Search,
  MoreHorizontal,
  Trash2,
  Pencil,
  Package,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ──────────────────────────────────────────────────────────────────────────────
// Status badge
// ──────────────────────────────────────────────────────────────────────────────
const statusConfig: Record<
  ProductStatus,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  [ProductStatus.PUBLISHED]: { label: "Published", variant: "default" },
  [ProductStatus.DRAFT]: { label: "Draft", variant: "secondary" },
  [ProductStatus.ARCHIVED]: { label: "Archived", variant: "outline" },
};

function StatusBadge({ status }: { status: ProductStatus }) {
  const config = statusConfig[status] ?? { label: status, variant: "secondary" };
  return (
    <Badge
      variant={config.variant}
      className={cn(
        "text-xs font-medium",
        status === ProductStatus.PUBLISHED && "bg-emerald-100 text-emerald-700 hover:bg-emerald-100",
        status === ProductStatus.DRAFT && "bg-amber-100 text-amber-700 hover:bg-amber-100",
        status === ProductStatus.ARCHIVED && "text-muted-foreground"
      )}
    >
      {config.label}
    </Badge>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Filter tabs
// ──────────────────────────────────────────────────────────────────────────────
const TABS: { label: string; value: "all" | ProductStatus }[] = [
  { label: "All", value: "all" },
  { label: "Active", value: ProductStatus.PUBLISHED },
  { label: "Draft", value: ProductStatus.DRAFT },
  { label: "Archived", value: ProductStatus.ARCHIVED },
];

// ──────────────────────────────────────────────────────────────────────────────
// Main page
// ──────────────────────────────────────────────────────────────────────────────
export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"all" | ProductStatus>("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    fetchProducts();
  }, []);

  async function fetchProducts() {
    try {
      const data = await api.get("/products");
      setProducts(data);
    } catch {
      toast.error("Failed to fetch products.");
    } finally {
      setLoading(false);
    }
  }

  const filtered = products.filter((p) => {
    const matchesTab = tab === "all" || p.status === tab;
    const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase());
    return matchesTab && matchesSearch;
  });

  const allSelected =
    filtered.length > 0 && filtered.every((p) => selected.includes(p.id));

  function toggleAll() {
    setSelected(allSelected ? [] : filtered.map((p) => p.id));
  }

  function toggleOne(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleDeleteOne(id: string) {
    try {
      await api.delete(`/products/${id}`);
      setProducts((prev) => prev.filter((p) => p.id !== id));
      toast.success("Product deleted.");
    } catch {
      toast.error("Failed to delete product.");
    } finally {
      setDeleteId(null);
    }
  }

  async function handleBulkDelete() {
    try {
      await api.delete("/products", { ids: selected });
      setProducts((prev) => prev.filter((p) => !selected.includes(p.id)));
      setSelected([]);
      toast.success(`${selected.length} products deleted.`);
    } catch {
      toast.error("Failed to delete selected products.");
    }
  }

  return (
    <AppShell>
      <div className="max-w-[1200px] mx-auto space-y-6">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Products</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {products.length} product{products.length !== 1 ? "s" : ""}
          </p>
        </div>
        <Button asChild size="sm" className="bg-[var(--primary)] hover:bg-[#006e52] text-white">
          <Link href="/products/new">
            <Plus size={14} className="mr-1.5" />
            Add product
          </Link>
        </Button>
      </div>

      {/* Card */}
      <div className="bg-card rounded-lg border border-border overflow-hidden shadow-sm">
        {/* Filter tabs */}
        <div className="flex items-center border-b border-border px-4 gap-1">
          {TABS.map((t) => (
            <button
              key={t.value}
              onClick={() => setTab(t.value)}
              className={cn(
                "px-3 py-3 text-sm font-medium border-b-2 transition-colors",
                tab === t.value
                  ? "border-[var(--primary)] text-[var(--primary)]"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Search + bulk bar */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-muted/30">
          <div className="relative flex-1 max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products…"
              className="w-full pl-8 pr-3 h-8 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring/50"
            />
          </div>
          {selected.length > 0 && (
            <Button
              variant="destructive"
              size="sm"
              onClick={handleBulkDelete}
              className="h-8 text-xs"
            >
              <Trash2 size={13} className="mr-1.5" />
              Delete {selected.length} selected
            </Button>
          )}
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/30">
              <tr className="text-left text-muted-foreground">
                <th className="w-10 pl-4 py-3">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    className="rounded border-border accent-[var(--primary)]"
                  />
                </th>
                <th className="py-3 pr-4 font-medium">Product</th>
                <th className="py-3 pr-4 font-medium">Status</th>
                <th className="py-3 pr-4 font-medium hidden md:table-cell">Date Added</th>
                <th className="py-3 pr-4 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading
                ? Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i}>
                      <td className="pl-4 py-3"><Skeleton className="h-4 w-4 rounded" /></td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3">
                          <Skeleton className="size-10 rounded-md" />
                          <Skeleton className="h-4 w-40 rounded" />
                        </div>
                      </td>
                      <td className="py-3 pr-4"><Skeleton className="h-5 w-16 rounded-full" /></td>
                      <td className="py-3 pr-4 hidden md:table-cell"><Skeleton className="h-4 w-24 rounded" /></td>
                      <td className="py-3 pr-4" />
                    </tr>
                  ))
                : filtered.map((product) => (
                    <tr
                      key={product.id}
                      className={cn(
                        "hover:bg-muted/20 transition-colors",
                        selected.includes(product.id) && "bg-primary/5"
                      )}
                    >
                      <td className="pl-4 py-3">
                        <input
                          type="checkbox"
                          checked={selected.includes(product.id)}
                          onChange={() => toggleOne(product.id)}
                          className="rounded border-border accent-[var(--primary)]"
                        />
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3">
                          {/* Thumbnail */}
                          <div className="size-10 rounded-md border border-border bg-muted flex items-center justify-center shrink-0 overflow-hidden">
                            {product.thumbnailUrl ? (
                              <img
                                src={product.thumbnailUrl}
                                alt={product.name}
                                className="size-full object-cover"
                              />
                            ) : (
                              <Package size={16} className="text-muted-foreground" />
                            )}
                          </div>
                          <div>
                            <Link
                              href={`/products/${product.id}`}
                              className="font-medium text-foreground hover:text-[var(--primary)] transition-colors line-clamp-1"
                            >
                              {product.name}
                            </Link>
                            {product.description && (
                              <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                                {product.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={product.status} />
                      </td>
                      <td className="py-3 pr-4 text-muted-foreground hidden md:table-cell">
                        {new Date(product.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>
                      <td className="py-3 pr-2">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7">
                              <MoreHorizontal size={14} />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem asChild>
                              <Link href={`/products/${product.id}`}>
                                <Pencil size={13} className="mr-2" />
                                Edit
                              </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => setDeleteId(product.id)}
                            >
                              <Trash2 size={13} className="mr-2" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>

          {!loading && filtered.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-2">
              <Package size={32} className="opacity-30" />
              <p className="text-sm font-medium">No products found</p>
              <p className="text-xs">
                {search ? "Try a different search term" : "Add your first product to get started"}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Confirm delete dialog */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete product?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The product and all its configuration
              data will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteId && handleDeleteOne(deleteId)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </div>
    </AppShell>
  );
}
