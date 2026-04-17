"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { ProductType, DesignTemplate } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowLeft,
  Plus,
  Box,
  Image,
  LayoutTemplate,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import AppShell from "@/components/app-shell";

const TYPE_OPTIONS = [
  {
    value: ProductType.TWO_D,
    label: "2D Customizable",
    icon: <Image size={28} />,
    description:
      "Flat design product — mug wrap, label, box print. Uses a flat template image with print areas.",
  },
  {
    value: ProductType.THREE_D,
    label: "3D Customizable",
    icon: <Box size={28} />,
    description:
      "3D model product — cup, bottle, package. Uses a GLB/GLTF model with UV-mapped print areas.",
  },
];

export default function NewProductPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [productType, setProductType] = useState<ProductType>(ProductType.TWO_D);
  const [designTemplateId, setDesignTemplateId] = useState("");
  const [saving, setSaving] = useState(false);

  const [templates, setTemplates] = useState<DesignTemplate[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(true);

  useEffect(() => {
    api
      .get("/design-templates")
      .then((data) => setTemplates(data.filter((t: DesignTemplate) => t.isActive)))
      .catch(() => toast.error("Failed to load design templates."))
      .finally(() => setTemplatesLoading(false));
  }, []);

  const selectedTemplate = templates.find((t) => t.id === designTemplateId);

  async function handleCreate() {
    if (!name.trim()) {
      toast.error("Product name is required.");
      return;
    }
    if (!designTemplateId) {
      toast.error("A design template is required.");
      return;
    }
    setSaving(true);
    try {
      const product = await api.post("/products", {
        name: name.trim(),
        description,
        productType,
        designTemplateId,
      });
      toast.success("Product created!");
      router.push(`/products/${product.id}`);
    } catch (e: any) {
      toast.error(e.message ?? "Failed to create product.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="max-w-xl space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild className="h-8 w-8">
            <Link href="/products">
              <ArrowLeft size={15} />
            </Link>
          </Button>
          <h1 className="text-lg font-semibold text-foreground">Add product</h1>
        </div>

        {/* Product Type */}
        <div className="bg-card rounded-lg border border-border shadow-sm p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Product Type</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Choose once — this determines the editor and configuration options.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {TYPE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => setProductType(opt.value)}
                className={cn(
                  "flex flex-col items-center gap-2 rounded-lg border-2 p-4 text-center transition-all",
                  productType === opt.value
                    ? "border-[var(--primary)] bg-primary/5"
                    : "border-border hover:border-[var(--primary)]/40 hover:bg-muted/30"
                )}
              >
                <div
                  className={cn(
                    "rounded-lg p-2",
                    productType === opt.value
                      ? "text-[var(--primary)]"
                      : "text-muted-foreground"
                  )}
                >
                  {opt.icon}
                </div>
                <p
                  className={cn(
                    "text-sm font-semibold",
                    productType === opt.value
                      ? "text-[var(--primary)]"
                      : "text-foreground"
                  )}
                >
                  {opt.label}
                </p>
                <p className="text-xs text-muted-foreground leading-snug">
                  {opt.description}
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* Design Template (required) */}
        <div className="bg-card rounded-lg border border-border shadow-sm p-5 space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Design Template <span className="text-destructive">*</span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Every product requires a template that defines tabs, print areas, and layers.
              </p>
            </div>
            <Link
              href="/design-templates/new"
              target="_blank"
              className="flex items-center gap-1 text-xs text-[var(--primary)] hover:underline shrink-0"
            >
              <Plus size={11} />
              New template
              <ExternalLink size={10} />
            </Link>
          </div>

          {templatesLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 rounded-lg" />
              ))}
            </div>
          ) : templates.length === 0 ? (
            <div className="rounded-lg border-2 border-dashed border-amber-300 bg-amber-50 dark:bg-amber-950/20 p-4">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                <AlertCircle size={15} className="shrink-0" />
                <p className="text-sm">
                  No active templates found.{" "}
                  <Link
                    href="/design-templates/new"
                    className="font-semibold underline"
                  >
                    Create one first
                  </Link>
                  .
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {templates.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => setDesignTemplateId(tpl.id)}
                  className={cn(
                    "w-full flex items-center gap-3 rounded-lg border-2 p-3 text-left transition-all",
                    designTemplateId === tpl.id
                      ? "border-[var(--primary)] bg-primary/5"
                      : "border-border hover:border-[var(--primary)]/40 hover:bg-muted/20"
                  )}
                >
                  {/* Thumbnail */}
                  <div className="size-10 rounded-md border border-border bg-muted flex items-center justify-center shrink-0 overflow-hidden">
                    {tpl.thumbnailUrl ? (
                      <img
                        src={tpl.thumbnailUrl}
                        alt={tpl.name}
                        className="size-full object-cover"
                      />
                    ) : (
                      <LayoutTemplate size={16} className="text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      {tpl.name}
                    </p>
                    {tpl.description && (
                      <p className="text-xs text-muted-foreground truncate">
                        {tpl.description}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {(tpl.tabs ?? []).length} tab
                      {(tpl.tabs ?? []).length !== 1 ? "s" : ""}
                    </p>
                  </div>
                  {designTemplateId === tpl.id && (
                    <CheckCircle2
                      size={16}
                      className="text-[var(--primary)] shrink-0"
                    />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Basic Info */}
        <div className="bg-card rounded-lg border border-border shadow-sm p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Basic Information</h2>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="name">
              Product name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                productType === ProductType.TWO_D
                  ? "e.g. Custom Mug Wrap, Box Label…"
                  : "e.g. Ceramic Cup, Glass Bottle…"
              }
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description">
              Description{" "}
              <span className="text-muted-foreground text-xs font-normal">
                (optional)
              </span>
            </Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Describe this product…"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" asChild>
              <Link href="/products">Cancel</Link>
            </Button>
            <Button
              onClick={handleCreate}
              disabled={saving || !name.trim() || !designTemplateId}
              className="bg-[var(--primary)] text-white hover:bg-[#006e52]"
            >
              <Plus size={14} className="mr-1.5" />
              {saving ? "Creating…" : "Create product"}
            </Button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
