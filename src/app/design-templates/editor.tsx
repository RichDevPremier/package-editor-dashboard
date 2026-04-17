"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { fabric } from "fabric";
import { api } from "@/lib/api";
import { DesignTemplate, TemplateLayerType } from "@/lib/types";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";

import {
  ArrowLeft, Plus, Trash2, Save, Package, Layers, Square,
  Type, Image as ImageIcon, Palette, Sparkles, CheckCircle2,
  Loader2, MousePointer2, UploadCloud, LayoutTemplate,
  Bold, Italic, AlignLeft, AlignCenter, AlignRight,
  FlipHorizontal, FlipVertical, Copy, Eye, EyeOff,
  ChevronUp, ChevronDown, X as XIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────────────────────
// Data types
// ─────────────────────────────────────────────────────────────────────────────
type DraftArea = {
  _key: string;
  name: string;          // ← used as stable identity for _podAKey
  x: number; y: number;
  width: number; height: number;
  rotation: number;
  widthMm: number; heightMm: number;
};

type DraftTab = {
  _key: string;
  name: string;
  areas: DraftArea[];
};

type PodLayerMeta = {
  id: string;
  name: string;
  type: "text" | "image" | "rect" | "clipart";
  visible: boolean;
  /** stores "tabName:::areaName" for persistence, or area._key during session */
  areaRef: string;
  isCustomizable: boolean;
  isRequired: boolean;
};

type TextProps = {
  fontFamily: string; fontSize: number; fill: string;
  fontWeight: "normal" | "bold"; fontStyle: "normal" | "italic";
  textAlign: "left" | "center" | "right";
  charSpacing: number; lineHeight: number; opacity: number;
};
type ImgProps = { opacity: number; flipX: boolean; flipY: boolean; };
type CanvasMode = "select" | "draw_area";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
let _uid = 0;
const uid = () => `k${_uid++}`;
const mkArea = (name = "Print Area"): DraftArea => ({ _key: uid(), name, x: 0.1, y: 0.1, width: 0.8, height: 0.5, rotation: 0, widthMm: 0, heightMm: 0 });
const mkTab  = (name = "Front"):       DraftTab  => ({ _key: uid(), name, areas: [mkArea()] });

const GOOGLE_FONTS = ["Inter","Roboto","Open Sans","Lato","Montserrat","Poppins","Nunito",
  "Raleway","Playfair Display","Dancing Script","Pacifico","Bebas Neue","Anton","Oswald","Lobster"];

async function uploadFile(file: File): Promise<string> {
  const { fileUrl } = await api.uploadMultipart("/uploads", file);
  return fileUrl as string;
}
const podUid = () => `pl_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

/**
 * Serialise only design layers (no area rects, no bg image).
 * We include every custom property so Fabric restores them.
 */
function serializeCanvasLayers(canvas: fabric.Canvas) {
  const json = canvas.toJSON(["_podLid", "_podAKey", "_isArea", "_isBg"]);
  return {
    ...json,
    objects: (json.objects ?? []).filter((o: any) => !o._isArea && !o._isBg),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// DropZone
// ─────────────────────────────────────────────────────────────────────────────
function DropZone({ onFile, uploading, exists, label, hint }: {
  onFile: (f: File) => void; uploading: boolean; exists: boolean; label: string; hint: string;
}) {
  const [drag, setDrag] = useState(false);
  return (
    <label className={cn("flex flex-col items-center justify-center w-full rounded-lg border-2 border-dashed p-5 cursor-pointer transition-colors",
      drag ? "border-[var(--primary)] bg-primary/5" : "border-border hover:border-[var(--primary)]/50 hover:bg-muted/20")}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}>
      <input type="file" accept="image/*" className="sr-only"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} disabled={uploading} />
      {uploading
        ? (<><Loader2 size={22} className="text-[var(--primary)] animate-spin mb-2" /><p className="text-sm">Uploading…</p></>)
        : exists
        ? (<><CheckCircle2 size={22} className="text-emerald-600 mb-2" /><p className="text-sm font-medium">Uploaded</p><p className="text-xs text-[var(--primary)] mt-0.5">Click to replace</p></>)
        : (<><UploadCloud size={22} className="text-muted-foreground/40 mb-2" /><p className="text-sm font-medium">{label}</p><p className="text-xs text-muted-foreground text-center mt-0.5">{hint}</p></>)}
    </label>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Editor
// ─────────────────────────────────────────────────────────────────────────────
export default function DesignTemplateEditorPage({ templateId }: { templateId?: string }) {
  const router  = useRouter();
  const isEdit  = !!templateId;

  // — meta —
  const [loading,          setLoading]          = useState(isEdit);
  const [saving,           setSaving]           = useState(false);
  const [name,             setName]             = useState("");
  const [description,      setDescription]      = useState("");
  const [isActive,         setIsActive]         = useState(true);
  const [thumbnailUrl,     setThumbnailUrl]     = useState<string | null>(null);
  const [uploadingThumb,   setUploadingThumb]   = useState(false);

  // — structural data —
  const [tabs,             setTabs]             = useState<DraftTab[]>([mkTab()]);
  const [activeTabKey,     setActiveTabKey]     = useState<string>("");
  const [selectedAreaKey,  setSelectedAreaKey]  = useState<string | null>(null);
  const [mode,             setMode]             = useState<CanvasMode>("select");

  // — stable refs so canvas callbacks never capture stale state —
  const tabsRef          = useRef<DraftTab[]>([]);
  const activeTabKeyRef  = useRef<string>("");
  const selectedAreaRef  = useRef<string | null>(null);
  const modeRef          = useRef<CanvasMode>("select");
  useEffect(() => { tabsRef.current = tabs; },                    [tabs]);
  useEffect(() => { activeTabKeyRef.current = activeTabKey; },    [activeTabKey]);
  useEffect(() => { selectedAreaRef.current = selectedAreaKey; }, [selectedAreaKey]);
  useEffect(() => { modeRef.current = mode; },                    [mode]);

  // — canvas —
  const canvasRef   = useRef<HTMLCanvasElement>(null);
  const fabricRef   = useRef<fabric.Canvas | null>(null);
  const drawStart   = useRef<{ x: number; y: number } | null>(null);
  const drawRectTmp = useRef<fabric.Rect | null>(null);

  /**
   * Per-tab saved canvas JSON.
   * Key = tab._key  (local session key)
   * Value = serializeCanvasLayers() result
   */
  const tabCanvasJSON = useRef<Record<string, any>>({});

  /** Whether Fabric has been initialised (used to trigger first paint) */
  const [canvasReady, setCanvasReady] = useState(false);

  // — layer sidebar —
  const podFileInput   = useRef<HTMLInputElement>(null);
  const [podLayers,    setPodLayers]    = useState<PodLayerMeta[]>([]);
  const podLayersRef   = useRef<PodLayerMeta[]>([]);
  useEffect(() => { podLayersRef.current = podLayers; }, [podLayers]);
  const [podSelectedId,  setPodSelectedId]  = useState<string | null>(null);
  const [podActiveType,  setPodActiveType]  = useState<"text" | "image" | null>(null);
  const [tProps, setTProps] = useState<TextProps>({ fontFamily: "Inter", fontSize: 40, fill: "#1a1a1a", fontWeight: "bold", fontStyle: "normal", textAlign: "center", charSpacing: 0, lineHeight: 1.16, opacity: 1 });
  const [iProps, setIProps] = useState<ImgProps>({ opacity: 1, flipX: false, flipY: false });
  const [selectedMeta, setSelectedMeta] = useState<{ isCustomizable: boolean; isRequired: boolean } | null>(null);

  // — derived —
  const activeTab   = tabs.find((t) => t._key === activeTabKey)   ?? null;
  const selectedArea = activeTab?.areas.find((a) => a._key === selectedAreaKey) ?? null;

  // ════════════════════════════════════════════════════════════
  // Load existing template
  // ════════════════════════════════════════════════════════════
  useEffect(() => {
    if (!isEdit) return;
    api.get(`/design-templates/${templateId}`)
      .then((data: DesignTemplate) => {
        setName(data.name);
        setDescription(data.description ?? "");
        setIsActive(data.isActive);
        setThumbnailUrl(data.thumbnailUrl);

        // Rebuild draft tabs from API
        const ts: DraftTab[] = (data.tabs ?? []).map((tab) => ({
          _key: uid(),
          name: tab.name,
          areas: (tab.printAreas ?? []).map((pa) => ({
            _key: uid(),
            name: pa.name,
            x: pa.x, y: pa.y,
            width: pa.width, height: pa.height,
            rotation: pa.rotation,
            widthMm: pa.widthMm, heightMm: pa.heightMm,
          })),
        }));
        const finalTabs = ts.length > 0 ? ts : [mkTab()];
        setTabs(finalTabs);
        tabsRef.current = finalTabs;

        // Restore canvas JSON per tab from configJson.canvasTabs
        // keyed by tab NAME (stable across sessions)
        const storedCanvasTabs = (data.configJson as any)?.canvasTabs ?? {};
        finalTabs.forEach((tab) => {
          if (storedCanvasTabs[tab.name]) {
            tabCanvasJSON.current[tab._key] = storedCanvasTabs[tab.name];
          }
        });

        // Restore pod layer metadata — stored areaRef is "tabName:::areaName"
        // Re-map to current session area key
        const storedMeta: (PodLayerMeta & { areaRef: string })[] = (data.configJson as any)?.podLayerMeta ?? [];
        // Build areaRef→key map: "tabName:::areaName" → area._key
        const areaRefToKey: Record<string, string> = {};
        finalTabs.forEach((tab) => {
          tab.areas.forEach((area) => {
            areaRefToKey[`${tab.name}:::${area.name}`] = area._key;
          });
        });
        const remapped = storedMeta.map((l) => ({
          ...l,
          areaRef: areaRefToKey[l.areaRef] ?? l.areaRef, // use key if found, else keep raw
        }));
        setPodLayers(remapped);
        podLayersRef.current = remapped;

        const firstTab = finalTabs[0];
        setActiveTabKey(firstTab._key);
        activeTabKeyRef.current = firstTab._key;
        if (firstTab.areas.length > 0) {
          setSelectedAreaKey(firstTab.areas[0]._key);
          selectedAreaRef.current = firstTab.areas[0]._key;
        }
      })
      .catch(() => toast.error("Failed to load template."))
      .finally(() => setLoading(false));
  }, [templateId]); // eslint-disable-line

  // Default tab key for new template
  useEffect(() => {
    if (!activeTabKey && tabs.length > 0) {
      setActiveTabKey(tabs[0]._key);
      activeTabKeyRef.current = tabs[0]._key;
      if (tabs[0].areas.length > 0) {
        setSelectedAreaKey(tabs[0].areas[0]._key);
        selectedAreaRef.current = tabs[0].areas[0]._key;
      }
    }
  }, [tabs, activeTabKey]);

  // ════════════════════════════════════════════════════════════
  // Init Fabric — runs ONCE after mount
  // ════════════════════════════════════════════════════════════
  useEffect(() => {
    if (!canvasRef.current) return;
    const canvas = new fabric.Canvas(canvasRef.current, {
      width: 800, height: 600,
      backgroundColor: "#e1e3e5",
      preserveObjectStacking: true,
    });
    fabricRef.current = canvas;

    // ── Draw mode ──
    canvas.on("mouse:down", (e) => {
      if (modeRef.current !== "draw_area") return;
      const pt = canvas.getPointer(e.e);
      drawStart.current = { x: pt.x, y: pt.y };
      const r = new fabric.Rect({ left: pt.x, top: pt.y, width: 0, height: 0, fill: "rgba(0,128,96,0.15)", stroke: "#008060", strokeWidth: 2, strokeDashArray: [5, 5], selectable: false, evented: false });
      drawRectTmp.current = r;
      canvas.add(r);
    });

    canvas.on("mouse:move", (e) => {
      if (!drawStart.current || !drawRectTmp.current) return;
      const pt = canvas.getPointer(e.e);
      const { x, y } = drawStart.current;
      drawRectTmp.current.set({ width: Math.abs(pt.x - x), height: Math.abs(pt.y - y), left: Math.min(x, pt.x), top: Math.min(y, pt.y) });
      canvas.requestRenderAll();
    });

    canvas.on("mouse:up", () => {
      if (modeRef.current !== "draw_area" || !drawStart.current || !drawRectTmp.current) return;
      const r = drawRectTmp.current;
      const CW = canvas.width!, CH = canvas.height!;
      const rW = r.width ?? 0, rH = r.height ?? 0;
      canvas.remove(r);
      drawStart.current = null; drawRectTmp.current = null;
      if (rW < 10 || rH < 10) return;

      const newArea: DraftArea = { _key: uid(), name: "Print Area", x: (r.left ?? 0) / CW, y: (r.top ?? 0) / CH, width: rW / CW, height: rH / CH, rotation: 0, widthMm: 0, heightMm: 0 };
      setTabs((prev) => prev.map((t) => t._key === activeTabKeyRef.current ? { ...t, areas: [...t.areas, newArea] } : t));
      setSelectedAreaKey(newArea._key);
      selectedAreaRef.current = newArea._key;
      setMode("select");
      // Add rect immediately (don't wait for React re-render)
      addAreaRectToCanvas(newArea, canvas);
    });

    // ── Selection sync ──
    canvas.on("selection:created", (e) => syncSel(e.selected?.[0] as any));
    canvas.on("selection:updated", (e) => syncSel(e.selected?.[0] as any));
    canvas.on("selection:cleared", () => { setPodSelectedId(null); setPodActiveType(null); setSelectedMeta(null); });

    // ── Label overlay ──
    canvas.on("after:render", () => {
      const ctx = canvas.getContext();
      const tab = tabsRef.current.find((t) => t._key === activeTabKeyRef.current);
      canvas.getObjects("rect").filter((o) => (o as any)._isArea).forEach((obj) => {
        const areaKey = (obj as any)._isArea as string;
        const area    = tab?.areas.find((a) => a._key === areaKey);
        if (!area) return;
        const l = (obj as any).left ?? 0, t = (obj as any).top ?? 0;
        const isSel = areaKey === selectedAreaRef.current;
        ctx.save();
        ctx.font = "bold 11px sans-serif";
        const tw = ctx.measureText(area.name).width;
        ctx.fillStyle = isSel ? "rgba(0,100,75,0.95)" : "rgba(0,128,96,0.75)";
        ctx.beginPath(); ctx.roundRect(l + 5, t + 5, tw + 12, 20, 4); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.fillText(area.name, l + 11, t + 19);
        ctx.restore();
      });
    });

    // ── Signal readiness — triggers initial paint ──
    setCanvasReady(true);

    return () => { canvas.dispose(); fabricRef.current = null; };
  }, []); // run once

  // ════════════════════════════════════════════════════════════
  // Paint active tab whenever: canvas becomes ready OR active tab changes
  // ════════════════════════════════════════════════════════════
  useEffect(() => {
    if (!canvasReady || !activeTabKey) return;
    const canvas = fabricRef.current; if (!canvas) return;
    const tab = tabsRef.current.find((t) => t._key === activeTabKey);
    if (tab) renderTab(activeTabKey, tab, canvas);
  }, [canvasReady, activeTabKey]); // eslint-disable-line

  // ════════════════════════════════════════════════════════════
  // renderTab — repaints canvas for the given tab.
  //
  // IMPORTANT rules:
  //  - Always keep background: "#e1e3e5" (hardcoded, never from canvas state)
  //  - Area rects are added AFTER loadFromJSON because loadFromJSON clears canvas
  //  - clipPath is re-applied to every design layer after loading
  // ════════════════════════════════════════════════════════════
  const CANVAS_BG = "#e1e3e5";

  const renderTab = useCallback((tabKey: string, tab: DraftTab, canvas: fabric.Canvas) => {
    const saved = tabCanvasJSON.current[tabKey];

    if (saved?.objects?.length) {
      // loadFromJSON restores all serialized properties including custom ones.
      // We always hardcode background so the canvas is never transparent.
      const jsonToLoad = {
        ...saved,
        background: CANVAS_BG,
        width:  canvas.width  ?? 800,
        height: canvas.height ?? 600,
      };

      canvas.loadFromJSON(jsonToLoad, () => {
        // Ensure canvas size and background are correct after load
        canvas.setWidth(800);
        canvas.setHeight(600);
        (canvas as any).backgroundColor = CANVAS_BG;

        // loadFromJSON cleared the canvas — re-add area rects on top
        tab.areas.forEach((area) => addAreaRectToCanvas(area, canvas));

        // Build pod layer sidebar from the canvas objects just loaded
        const newMetas: PodLayerMeta[] = [];
        canvas.getObjects().filter((o) => (o as any)._podLid).forEach((obj) => {
          const lid     = (obj as any)._podLid as string;
          const podAKey = (obj as any)._podAKey as string | undefined;

          // Re-clip to the matching area
          const matchedArea = tab.areas.find((a) => a.name === podAKey) ?? tab.areas[0];
          if (matchedArea) clipObjToArea(obj, matchedArea, canvas);

          const existingMeta = podLayersRef.current.find((l) => l.id === lid);
          newMetas.push({
            id:             lid,
            name:           existingMeta?.name ?? (obj instanceof fabric.IText ? "Text Layer" : "Image Layer"),
            type:           obj instanceof fabric.IText ? "text" : obj instanceof fabric.Image ? "image" : "rect",
            visible:        (obj as any).visible !== false,
            areaRef:        matchedArea?._key ?? "",
            isCustomizable: existingMeta?.isCustomizable ?? true,
            isRequired:     existingMeta?.isRequired ?? false,
          });
        });

        // Keep area rects at the bottom of the stack
        canvas.getObjects("rect").filter((o) => (o as any)._isArea).forEach((o) => canvas.sendToBack(o));
        setPodLayers(newMetas);
        podLayersRef.current = newMetas;
        canvas.requestRenderAll();
      });
    } else {
      // No saved design layers — clear canvas and draw areas only
      canvas.clear();
      (canvas as any).backgroundColor = CANVAS_BG;
      canvas.setWidth(800);
      canvas.setHeight(600);
      tab.areas.forEach((area) => addAreaRectToCanvas(area, canvas));
      setPodLayers([]);
      podLayersRef.current = [];
      canvas.requestRenderAll();
    }
  }, []); // stable — never recreated

  // ════════════════════════════════════════════════════════════
  // addAreaRectToCanvas — adds ONE area rect with events
  // ════════════════════════════════════════════════════════════
  function addAreaRectToCanvas(area: DraftArea, canvas: fabric.Canvas) {
    const CW = canvas.width!, CH = canvas.height!;
    const isSel = area._key === selectedAreaRef.current;

    const rect = new fabric.Rect({
      left: area.x * CW, top: area.y * CH,
      width: area.width * CW, height: area.height * CH,
      angle: area.rotation,
      fill:        isSel ? "rgba(0,128,96,0.22)" : "rgba(0,128,96,0.10)",
      stroke:      isSel ? "#008060" : "#00a870",
      strokeWidth: isSel ? 2.5 : 1.5,
      strokeDashArray: [5, 5],
      selectable: true, evented: true,
      hasControls: true, hasBorders: true,
      cornerColor: "#008060", cornerStyle: "circle" as any, transparentCorners: false,
    });
    (rect as any)._isArea = area._key;

    rect.on("mousedown", () => {
      setSelectedAreaKey(area._key);
      selectedAreaRef.current = area._key;
      highlightArea(area._key, canvas);
    });

    rect.on("modified", () => {
      const sx = rect.scaleX ?? 1, sy = rect.scaleY ?? 1;
      const nx = (rect.left ?? 0) / CW, ny = (rect.top ?? 0) / CH;
      const nw = ((rect.width ?? 0) * sx) / CW, nh = ((rect.height ?? 0) * sy) / CH;
      rect.set({ scaleX: 1, scaleY: 1, width: nw * CW, height: nh * CH });
      // Update state — using functional update so closure is always fresh
      setTabs((prev) => prev.map((t) =>
        t._key !== activeTabKeyRef.current ? t : {
          ...t, areas: t.areas.map((a) => a._key !== area._key ? a : { ...a, x: nx, y: ny, width: nw, height: nh }),
        }
      ));
    });

    canvas.add(rect);
    // Always keep area rects underneath design layers
    canvas.sendToBack(rect);
  }

  function highlightArea(selKey: string, canvas: fabric.Canvas) {
    canvas.getObjects("rect").filter((o) => (o as any)._isArea).forEach((o) => {
      const sel = (o as any)._isArea === selKey;
      (o as fabric.Rect).set({ fill: sel ? "rgba(0,128,96,0.22)" : "rgba(0,128,96,0.10)", stroke: sel ? "#008060" : "#00a870", strokeWidth: sel ? 2.5 : 1.5 });
    });
    canvas.requestRenderAll();
  }

  // ════════════════════════════════════════════════════════════
  // clipObjToArea — sets clipPath to the area rect's pixel bounds
  // ════════════════════════════════════════════════════════════
  function clipObjToArea(obj: fabric.Object, area: DraftArea, canvas: fabric.Canvas) {
    const CW = canvas.width!, CH = canvas.height!;
    // Try to find the actual rect first (most accurate after transforms)
    const areaRect = canvas.getObjects("rect").find((o) => (o as any)._isArea === area._key) as fabric.Rect | undefined;
    const l = areaRect ? (areaRect.left ?? area.x * CW) : area.x * CW;
    const t = areaRect ? (areaRect.top  ?? area.y * CH) : area.y * CH;
    const w = areaRect ? ((areaRect.width  ?? 0) * (areaRect.scaleX ?? 1)) : area.width  * CW;
    const h = areaRect ? ((areaRect.height ?? 0) * (areaRect.scaleY ?? 1)) : area.height * CH;
    (obj as any).clipPath = new fabric.Rect({ left: l, top: t, width: w, height: h, absolutePositioned: true });
  }

  // ════════════════════════════════════════════════════════════
  // syncSel — keep React state in sync with canvas selection
  // ════════════════════════════════════════════════════════════
  function syncSel(obj: any) {
    if (!obj) return;
    const canvas = fabricRef.current;
    if (obj._isArea) {
      setSelectedAreaKey(obj._isArea);
      selectedAreaRef.current = obj._isArea;
      if (canvas) highlightArea(obj._isArea, canvas);
    }
    if (obj._podLid) {
      setPodSelectedId(obj._podLid);
      const meta = podLayersRef.current.find((l) => l.id === obj._podLid);
      if (meta) setSelectedMeta({ isCustomizable: meta.isCustomizable, isRequired: meta.isRequired });
      if (obj instanceof fabric.IText) {
        setPodActiveType("text");
        setTProps({ fontFamily: obj.fontFamily ?? "Inter", fontSize: (obj as any).fontSize ?? 40, fill: String(obj.fill ?? "#1a1a1a"), fontWeight: obj.fontWeight === "bold" ? "bold" : "normal", fontStyle: obj.fontStyle === "italic" ? "italic" : "normal", textAlign: (obj.textAlign ?? "left") as any, charSpacing: (obj as any).charSpacing ?? 0, lineHeight: (obj as any).lineHeight ?? 1.16, opacity: (obj as any).opacity ?? 1 });
      } else if (obj instanceof fabric.Image) {
        setPodActiveType("image");
        setIProps({ opacity: (obj as any).opacity ?? 1, flipX: !!(obj as any).flipX, flipY: !!(obj as any).flipY });
      } else { setPodActiveType(null); }
    }
  }

  // ════════════════════════════════════════════════════════════
  // Tab switching — saves current canvas before switching
  // ════════════════════════════════════════════════════════════
  const switchTab = (newKey: string) => {
    const canvas = fabricRef.current;
    if (canvas && activeTabKey && activeTabKey !== newKey) {
      // Snapshot current tab design layers
      tabCanvasJSON.current[activeTabKey] = serializeCanvasLayers(canvas);
    }
    setActiveTabKey(newKey);
    activeTabKeyRef.current = newKey;
    setSelectedAreaKey(null);
    selectedAreaRef.current = null;
    setPodSelectedId(null); setPodActiveType(null); setSelectedMeta(null);

    const newTab = tabsRef.current.find((t) => t._key === newKey);
    if (canvas && newTab) renderTab(newKey, newTab, canvas);
  };

  // ════════════════════════════════════════════════════════════
  // Tab helpers
  // ════════════════════════════════════════════════════════════
  const addTab = () => {
    const canvas = fabricRef.current;
    if (canvas && activeTabKey) tabCanvasJSON.current[activeTabKey] = serializeCanvasLayers(canvas);
    const t = mkTab(`Tab ${tabs.length + 1}`);
    setTabs((p) => [...p, t]);
    tabsRef.current = [...tabsRef.current, t];
    switchTab(t._key);
  };

  const deleteTab = (key: string) => {
    if (tabs.length === 1) { toast.error("Need at least one tab."); return; }
    delete tabCanvasJSON.current[key];
    const next = tabs.filter((t) => t._key !== key);
    setTabs(next); tabsRef.current = next;
    if (activeTabKey === key) switchTab(next[0]._key);
  };

  const renameTab = (key: string, val: string) =>
    setTabs((p) => p.map((t) => t._key === key ? { ...t, name: val } : t));

  // ════════════════════════════════════════════════════════════
  // Area helpers
  // ════════════════════════════════════════════════════════════
  const addArea = () => {
    const a = mkArea();
    setTabs((p) => p.map((t) => t._key === activeTabKey ? { ...t, areas: [...t.areas, a] } : t));
    setSelectedAreaKey(a._key); selectedAreaRef.current = a._key;
    if (fabricRef.current) addAreaRectToCanvas(a, fabricRef.current);
  };

  const deleteArea = (key: string) => {
    const canvas = fabricRef.current;
    if (canvas) {
      canvas.getObjects("rect").filter((o) => (o as any)._isArea === key).forEach((o) => canvas.remove(o));
      canvas.getObjects().filter((o) => (o as any)._podAKey === key).forEach((o) => canvas.remove(o));
      canvas.requestRenderAll();
    }
    setPodLayers((p) => p.filter((l) => l.areaRef !== key));
    setTabs((p) => p.map((t) => t._key === activeTabKey ? { ...t, areas: t.areas.filter((a) => a._key !== key) } : t));
    if (selectedAreaKey === key) { setSelectedAreaKey(null); selectedAreaRef.current = null; }
  };

  const patchArea = (key: string, patch: Partial<DraftArea>) => {
    setTabs((p) => p.map((t) =>
      t._key !== activeTabKey ? t : { ...t, areas: t.areas.map((a) => a._key === key ? { ...a, ...patch } : a) }
    ));
    const canvas = fabricRef.current;
    if (canvas && (patch.x !== undefined || patch.y !== undefined || patch.width !== undefined || patch.height !== undefined || patch.rotation !== undefined)) {
      const rect = canvas.getObjects("rect").find((o) => (o as any)._isArea === key) as fabric.Rect | undefined;
      if (rect) {
        const CW = canvas.width!, CH = canvas.height!;
        const cur = activeTab?.areas.find((a) => a._key === key);
        const m = { ...cur!, ...patch };
        rect.set({ left: m.x * CW, top: m.y * CH, width: m.width * CW, height: m.height * CH, angle: m.rotation });
        canvas.requestRenderAll();
      }
    }
  };

  // ════════════════════════════════════════════════════════════
  // POD layer helpers
  // ════════════════════════════════════════════════════════════
  const getAreaBounds = (areaKey: string) => {
    const canvas = fabricRef.current; if (!canvas) return null;
    const rect = canvas.getObjects("rect").find((o) => (o as any)._isArea === areaKey) as fabric.Rect | undefined;
    if (!rect) return null;
    const sx = rect.scaleX ?? 1, sy = rect.scaleY ?? 1;
    const w = (rect.width ?? 0) * sx, h = (rect.height ?? 0) * sy;
    const l = rect.left ?? 0, t = rect.top ?? 0;
    return { left: l, top: t, width: w, height: h, cx: l + w / 2, cy: t + h / 2 };
  };

  const getPodObj = (lid: string) => fabricRef.current?.getObjects().find((o) => (o as any)._podLid === lid);

  const podAddText = () => {
    const canvas = fabricRef.current; if (!canvas) return;
    if (!selectedAreaKey) { toast.error("Select a print area first."); return; }
    const bounds = getAreaBounds(selectedAreaKey);
    if (!bounds) { toast.error("Print area not visible on canvas."); return; }
    const area = activeTab?.areas.find((a) => a._key === selectedAreaKey);
    if (!area) return;

    const lid = podUid();
    const fontSize = Math.min(72, Math.max(24, Math.round(bounds.height * 0.18)));
    const t = new fabric.IText("Your Text", {
      left: bounds.cx, top: bounds.cy, originX: "center", originY: "center",
      fontFamily: "Inter", fontSize, fill: "#1a1a1a", fontWeight: "bold", textAlign: "center",
    } as any);
    (t as any)._podLid  = lid;
    (t as any)._podAKey = area.name; // ← area NAME (stable, used in save/restore)
    // Note: no clip in the template editor — let the designer see the full text
    canvas.add(t); canvas.setActiveObject(t); canvas.requestRenderAll();

    const meta: PodLayerMeta = { id: lid, name: "Text Layer", type: "text", visible: true, areaRef: selectedAreaKey, isCustomizable: true, isRequired: false };
    setPodLayers((p) => [meta, ...p]);
    podLayersRef.current = [meta, ...podLayersRef.current];
    setPodSelectedId(lid); setPodActiveType("text"); setSelectedMeta({ isCustomizable: true, isRequired: false });
    setTProps((p) => ({ ...p, fontSize, fontFamily: "Inter", fill: "#1a1a1a", fontWeight: "bold", textAlign: "center" }));
  };

  const podOnFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    const canvas = fabricRef.current; if (!canvas) return;
    if (!selectedAreaKey) { toast.error("Select a print area first."); return; }
    const bounds = getAreaBounds(selectedAreaKey);
    if (!bounds) { toast.error("Print area not visible on canvas."); return; }
    const area = activeTab?.areas.find((a) => a._key === selectedAreaKey);
    if (!area) return;

    const lid = podUid();
    const reader = new FileReader();
    reader.onload = (ev) => {
      fabric.Image.fromURL(ev.target!.result as string, (img: any) => {
        const scale = Math.min(bounds.width * 0.9 / (img.width || 1), bounds.height * 0.9 / (img.height || 1));
        img.set({ left: bounds.cx, top: bounds.cy, originX: "center", originY: "center", scaleX: scale, scaleY: scale });
        (img as any)._podLid  = lid;
        (img as any)._podAKey = area.name; // ← area NAME
        // Note: no clip in the template editor
        canvas.add(img); canvas.setActiveObject(img); canvas.requestRenderAll();
        const meta: PodLayerMeta = { id: lid, name: file.name.replace(/\.[^.]+$/, ""), type: "image", visible: true, areaRef: selectedAreaKey!, isCustomizable: false, isRequired: false };
        setPodLayers((p) => [meta, ...p]);
        podLayersRef.current = [meta, ...podLayersRef.current];
        setPodSelectedId(lid); setPodActiveType("image"); setSelectedMeta({ isCustomizable: false, isRequired: false });
        setIProps({ opacity: 1, flipX: false, flipY: false });
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const applyT = (patch: Partial<TextProps>) => { const obj = getPodObj(podSelectedId!); if (!(obj instanceof fabric.IText)) return; obj.set(patch as any); fabricRef.current?.requestRenderAll(); setTProps((p) => ({ ...p, ...patch })); };
  const applyI = (patch: Partial<ImgProps>)  => { const obj = getPodObj(podSelectedId!); if (!obj) return; obj.set(patch as any); fabricRef.current?.requestRenderAll(); setIProps((p) => ({ ...p, ...patch })); };

  const podDelete = (lid: string) => {
    const obj = getPodObj(lid); if (obj) fabricRef.current?.remove(obj);
    fabricRef.current?.requestRenderAll();
    setPodLayers((p) => p.filter((l) => l.id !== lid));
    podLayersRef.current = podLayersRef.current.filter((l) => l.id !== lid);
    if (podSelectedId === lid) { setPodSelectedId(null); setPodActiveType(null); setSelectedMeta(null); }
  };

  const podToggleVis = (lid: string) => {
    const obj = getPodObj(lid); if (!obj) return;
    const nxt = !(obj as any).visible; obj.set({ visible: nxt });
    fabricRef.current?.requestRenderAll();
    setPodLayers((p) => p.map((l) => l.id === lid ? { ...l, visible: nxt } : l));
  };

  const podDuplicate = (lid: string) => {
    const obj = getPodObj(lid); const canvas = fabricRef.current; if (!obj || !canvas) return;
    obj.clone((c: any) => {
      const nl = podUid(); c._podLid = nl; c.left = (c.left || 0) + 20; c.top = (c.top || 0) + 20;
      const orig = podLayersRef.current.find((l) => l.id === lid);
      if (orig) {
        const area = activeTab?.areas.find((a) => a._key === orig.areaRef);
        if (area) { c._podAKey = area.name; clipObjToArea(c, area, canvas); }
      }
      canvas.add(c); canvas.setActiveObject(c); canvas.requestRenderAll();
      if (orig) {
        const nm: PodLayerMeta = { ...orig, id: nl, name: orig.name + " copy" };
        setPodLayers((p) => [nm, ...p]);
        podLayersRef.current = [nm, ...podLayersRef.current];
      }
    });
  };

  const podMove = (lid: string, dir: -1 | 1) => {
    const obj = getPodObj(lid); const canvas = fabricRef.current; if (!obj || !canvas) return;
    dir === 1 ? canvas.bringForward(obj) : canvas.sendBackwards(obj);
    canvas.requestRenderAll();
    setPodLayers((p) => { const i = p.findIndex((l) => l.id === lid), j = i + dir; if (j < 0 || j >= p.length) return p; const n = [...p]; [n[i], n[j]] = [n[j], n[i]]; return n; });
  };

  const patchMeta = (lid: string, patch: Partial<PodLayerMeta>) => {
    setPodLayers((p) => p.map((l) => l.id === lid ? { ...l, ...patch } : l));
    podLayersRef.current = podLayersRef.current.map((l) => l.id === lid ? { ...l, ...patch } : l);
    if (lid === podSelectedId) setSelectedMeta((m) => m ? { ...m, ...patch } : null);
  };

  // ════════════════════════════════════════════════════════════
  // Save
  // ════════════════════════════════════════════════════════════
  const handleSave = async () => {
    if (!name.trim()) { toast.error("Template name is required."); return; }
    setSaving(true);

    // Snapshot active tab before saving
    const canvas = fabricRef.current;
    if (canvas && activeTabKey) {
      tabCanvasJSON.current[activeTabKey] = serializeCanvasLayers(canvas);
    }

    // Build canvasTabs keyed by TAB NAME (stable across sessions)
    const canvasTabs: Record<string, any> = {};
    tabs.forEach((tab) => {
      const saved = tabCanvasJSON.current[tab._key];
      if (saved) canvasTabs[tab.name] = saved;
    });

    // Build pod layer meta: store areaRef as "tabName:::areaName" for persistence
    // (area._key is ephemeral; area name is stable)
    const areaKeyInfo: Record<string, { tabName: string; areaName: string }> = {};
    tabs.forEach((tab) => {
      tab.areas.forEach((area) => {
        areaKeyInfo[area._key] = { tabName: tab.name, areaName: area.name };
      });
    });

    const podLayerMeta = podLayersRef.current.map((l) => {
      const info = areaKeyInfo[l.areaRef];
      return { ...l, areaRef: info ? `${info.tabName}:::${info.areaName}` : l.areaRef };
    });

    // Build TemplateLayer DB records: derive from canvas objects per area
    //  _podAKey on canvas objects = AREA NAME (set when layer was added)
    const tabPayload = tabs.map((tab, ti) => {
      const tabCJson = tabCanvasJSON.current[tab._key];
      const allObjs: any[] = tabCJson?.objects ?? [];

      return {
        name: tab.name,
        sortOrder: ti,
        printAreas: tab.areas.map((area, ai) => {
          // Match by area NAME (the value stored in _podAKey)
          const areaObjs = allObjs.filter((o: any) => o._podAKey === area.name);
          const layers = areaObjs.map((o: any, li: number) => {
            const meta = podLayersRef.current.find((m) => m.id === o._podLid);
            const type = (o.type === "i-text" || o.type === "text") ? "TEXT" : "IMAGE";
            return {
              name:            meta?.name ?? `Layer ${li + 1}`,
              type,
              sortOrder:       li,
              isCustomizable:  meta?.isCustomizable ?? true,
              isRequired:      meta?.isRequired     ?? false,
              config:          { canvasData: o },
            };
          });
          return { name: area.name, x: area.x, y: area.y, width: area.width, height: area.height, rotation: area.rotation, widthMm: area.widthMm, heightMm: area.heightMm, sortOrder: ai, layers };
        }),
      };
    });

    const payload = {
      name:        name.trim(),
      description: description.trim() || undefined,
      isActive,
      thumbnailUrl: thumbnailUrl ?? undefined,
      configJson:  { canvasTabs, podLayerMeta },
      tabs:        tabPayload,
    };

    try {
      if (isEdit) {
        await api.patch(`/design-templates/${templateId}`, payload);
        toast.success("Template saved.");
      } else {
        const created: DesignTemplate = await api.post("/design-templates", payload);
        toast.success("Template created!");
        router.push(`/design-templates/${created.id}`);
      }
    } catch (e: any) { toast.error(e.message ?? "Save failed."); }
    finally { setSaving(false); }
  };

  const handleThumbUpload = async (file: File) => {
    setUploadingThumb(true);
    try { setThumbnailUrl(await uploadFile(file)); }
    catch { toast.error("Upload failed."); }
    finally { setUploadingThumb(false); }
  };

  // ════════════════════════════════════════════════════════════
  // Render
  // ════════════════════════════════════════════════════════════
  if (loading) return (
    <div className="h-screen flex items-center justify-center bg-background">
      <Loader2 size={32} className="animate-spin text-[var(--primary)]" />
    </div>
  );

  const totalLayers = podLayers.length;
  const totalAreas  = tabs.reduce((s, t) => s + t.areas.length, 0);

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-background">
      <input ref={podFileInput} type="file" accept="image/*" className="hidden" onChange={podOnFile} />

      {/* ── HEADER ─────────────────────────────────────────────── */}
      <header className="h-12 border-b border-border bg-card flex items-center gap-3 px-4 shrink-0 z-40 shadow-sm">
        <Button variant="ghost" size="icon" asChild className="h-8 w-8">
          <Link href="/design-templates"><ArrowLeft size={15} /></Link>
        </Button>
        <h1 className="text-sm font-semibold text-foreground flex items-center gap-2">
          {name || (isEdit ? "Edit Template" : "New Template")}
          <Badge variant="outline" className={cn("text-[10px] py-0", isActive ? "border-emerald-500 text-emerald-600" : "border-zinc-400 text-zinc-500")}>
            {isActive ? "Active" : "Inactive"}
          </Badge>
        </h1>

        <div className="h-4 w-px bg-border mx-1" />

        {/* Tab switcher */}
        <div className="flex gap-1 bg-muted/30 p-1 rounded-md border border-border overflow-x-auto max-w-sm">
          {tabs.map((tab) => (
            <button key={tab._key} onClick={() => switchTab(tab._key)}
              onDoubleClick={() => { const n = prompt("Rename tab:", tab.name); if (n?.trim()) renameTab(tab._key, n.trim()); }}
              className={cn("h-7 px-3 text-xs rounded font-medium whitespace-nowrap transition-colors",
                activeTabKey === tab._key ? "bg-[var(--primary)] text-white shadow-sm" : "text-muted-foreground hover:text-foreground hover:bg-muted")}>
              {tab.name}
            </button>
          ))}
          <button onClick={addTab} className="h-7 px-2 text-xs rounded text-muted-foreground hover:text-foreground hover:bg-muted flex items-center gap-1 whitespace-nowrap">
            <Plus size={11} /> Tab
          </button>
        </div>

        <div className="h-4 w-px bg-border mx-1" />

        {/* Mode */}
        <div className="flex gap-1 bg-muted/30 p-1 rounded-md border border-border">
          <Button variant={mode === "select"    ? "secondary" : "ghost"} size="sm"
            className={cn("h-7 px-2 text-xs", mode === "select"    && "bg-background shadow-sm text-[var(--primary)]")} onClick={() => setMode("select")}>
            <MousePointer2 size={13} className="mr-1" /> Select
          </Button>
          <Button variant={mode === "draw_area" ? "secondary" : "ghost"} size="sm"
            className={cn("h-7 px-2 text-xs", mode === "draw_area" && "bg-[var(--primary)]/10 text-[var(--primary)] border")} onClick={() => setMode("draw_area")}>
            <Square size={13} className="mr-1" /> Draw Area
          </Button>
        </div>

        <div className="h-4 w-px bg-border mx-1" />

        {/* Layer add buttons */}
        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={podAddText} disabled={!selectedAreaKey}>
          <Type size={12} className="mr-1.5 text-blue-500" /> Add Text
        </Button>
        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => podFileInput.current?.click()} disabled={!selectedAreaKey}>
          <ImageIcon size={12} className="mr-1.5 text-emerald-500" /> Add Image
        </Button>

        <div className="ml-auto flex items-center gap-3">
          <span className="text-xs text-muted-foreground hidden lg:block">
            {tabs.length} tab{tabs.length !== 1 ? "s" : ""} · {totalAreas} area{totalAreas !== 1 ? "s" : ""} · {totalLayers} layer{totalLayers !== 1 ? "s" : ""}
          </span>
          <Button size="sm" onClick={handleSave} disabled={saving} className="bg-[var(--primary)] hover:bg-[#006e52] text-white">
            {saving ? <Loader2 size={13} className="mr-1.5 animate-spin" /> : <Save size={13} className="mr-1.5" />}
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </header>

      {/* ── WORKSPACE ──────────────────────────────────────────── */}
      <main className="flex flex-1 overflow-hidden">

        {/* Canvas */}
        <section className="flex-1 overflow-auto flex flex-col items-center justify-start p-6 gap-2 bg-[#e8eaed]">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-blue-500" />
            {activeTab?.name ?? "—"} · {mode === "draw_area" ? "Drag to draw a print area" : "Select area → Add Text or Image in toolbar"}
          </p>
          <div className="rounded-xl overflow-hidden shadow-xl"
            style={{ backgroundImage: "repeating-conic-gradient(#d1d5db 0% 25%,#f3f4f6 0% 50%)", backgroundSize: "16px 16px", cursor: mode === "draw_area" ? "crosshair" : "default" }}>
            <canvas ref={canvasRef} />
          </div>
          <p className="text-[10px] text-muted-foreground text-center max-w-sm">
            Design layers (text, images) placed here will be <strong>automatically applied</strong> to any product that uses this template.
          </p>
        </section>

        {/* Right panel */}
        <aside className="w-[420px] border-l border-border bg-muted/10 shrink-0 flex flex-col overflow-y-auto shadow-xl z-20">
          <Tabs defaultValue="layers" className="w-full">
            <TabsList className="bg-card w-full h-12 rounded-none border-b border-border justify-start px-2 sticky top-0 z-30">
              {[
                { value: "info",   icon: <Package size={13} />, label: "Info" },
                { value: "areas",  icon: <Square  size={13} />, label: "Print Areas" },
                { value: "layers", icon: <Layers  size={13} />, label: "Layers" },
              ].map((t) => (
                <TabsTrigger key={t.value} value={t.value}
                  className="flex items-center gap-1.5 px-3 text-[11px] uppercase tracking-wider font-semibold data-[state=active]:border-b-2 data-[state=active]:border-[var(--primary)] data-[state=active]:text-[var(--primary)] data-[state=active]:shadow-none rounded-none bg-transparent">
                  {t.icon}{t.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <div className="p-4 bg-background min-h-full space-y-4">

              {/* ── INFO ─────────────────────────────────────────── */}
              <TabsContent value="info" className="mt-0 space-y-4">
                <PanelCard title="Template Info">
                  <div className="space-y-3">
                    <PanelField label="Name *"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Pizza Box Front" /></PanelField>
                    <PanelField label="Description"><Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Describe this prebuilt template…" /></PanelField>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="rounded accent-[var(--primary)]" />
                      <span className="text-sm">Active — assignable to products</span>
                    </label>
                  </div>
                </PanelCard>
                <PanelCard title="Preview Thumbnail" sub="Shown in the template picker">
                  <DropZone label="Upload thumbnail" hint="PNG or JPG" uploading={uploadingThumb} exists={!!thumbnailUrl} onFile={handleThumbUpload} />
                  {thumbnailUrl && <img src={thumbnailUrl} alt="thumb" className="mt-2 rounded border h-16 object-contain" />}
                </PanelCard>
                <PanelCard title="Tabs">
                  <div className="space-y-2">
                    {tabs.map((tab) => (
                      <div key={tab._key} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 cursor-pointer", tab._key === activeTabKey ? "border-[var(--primary)] bg-primary/5" : "border-border hover:bg-muted/30")}
                        onClick={() => switchTab(tab._key)}>
                        <LayoutTemplate size={13} className="text-muted-foreground shrink-0" />
                        <input value={tab.name} onChange={(e) => renameTab(tab._key, e.target.value)}
                          className="flex-1 text-sm bg-transparent focus:outline-none" onClick={(e) => e.stopPropagation()} />
                        <span className="text-xs text-muted-foreground shrink-0">{tab.areas.length} area{tab.areas.length !== 1 ? "s" : ""}</span>
                        <button onClick={(e) => { e.stopPropagation(); deleteTab(tab._key); }} className="text-muted-foreground hover:text-destructive"><Trash2 size={13} /></button>
                      </div>
                    ))}
                    <button onClick={addTab} className="flex items-center gap-1 text-xs text-[var(--primary)] hover:underline"><Plus size={11} /> Add tab</button>
                  </div>
                </PanelCard>
              </TabsContent>

              {/* ── PRINT AREAS ────────────────────────────────────── */}
              <TabsContent value="areas" className="mt-0 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-muted-foreground font-medium">
                    {activeTab?.areas.length ?? 0} area{(activeTab?.areas.length ?? 0) !== 1 ? "s" : ""} in <strong>{activeTab?.name}</strong>
                  </p>
                  <div className="flex gap-1">
                    <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setMode("draw_area")}><Square size={12} className="mr-1" /> Draw</Button>
                    <Button variant="outline" size="sm" className="h-7 text-xs" onClick={addArea}><Plus size={12} className="mr-1" /> Add</Button>
                  </div>
                </div>

                {(activeTab?.areas.length ?? 0) === 0 && (
                  <div className="rounded-lg border-2 border-dashed border-border py-10 text-center text-muted-foreground">
                    <Square size={26} className="mx-auto opacity-30 mb-2" />
                    <p className="text-sm font-medium">No print areas</p>
                    <p className="text-xs mt-1">Use Draw mode or click Add</p>
                  </div>
                )}

                {activeTab?.areas.map((area) => {
                  const isSel = selectedAreaKey === area._key;
                  return (
                    <div key={area._key}
                      className={cn("rounded-lg border overflow-hidden shadow-sm cursor-pointer", isSel ? "border-[var(--primary)] ring-1 ring-[var(--primary)]/30" : "border-border")}
                      onClick={() => { setSelectedAreaKey(area._key); selectedAreaRef.current = area._key; if (fabricRef.current) highlightArea(area._key, fabricRef.current); }}>
                      <div className="flex items-center gap-2 px-4 py-2.5 bg-muted/5 border-b border-border">
                        <Square size={13} className="text-[var(--primary)] shrink-0" />
                        <input value={area.name}
                          onChange={(e) => patchArea(area._key, { name: e.target.value })}
                          onClick={(e) => e.stopPropagation()}
                          className="flex-1 bg-transparent text-sm font-semibold focus:outline-none min-w-0" placeholder="Area name" />
                        <button onClick={(e) => { e.stopPropagation(); deleteArea(area._key); }} className="text-muted-foreground hover:text-destructive"><Trash2 size={13} /></button>
                      </div>
                      {isSel && (
                        <div className="px-4 py-3 bg-background space-y-3" onClick={(e) => e.stopPropagation()}>
                          <div>
                            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-2">Position &amp; Size (0–1 normalised)</p>
                            <div className="grid grid-cols-3 gap-2">
                              {(["x","y","width","height","rotation"] as const).map((f) => (
                                <div key={f} className="space-y-1">
                                  <label className="text-[10px] text-muted-foreground uppercase tracking-wide">{f}</label>
                                  <input type="number" step={f === "rotation" ? "1" : "0.001"} min="0"
                                    value={Number(area[f]).toFixed(f === "rotation" ? 1 : 4)}
                                    onChange={(e) => patchArea(area._key, { [f]: parseFloat(e.target.value) || 0 })}
                                    className="w-full h-8 px-2 rounded border border-input bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
                                </div>
                              ))}
                            </div>
                          </div>
                          <div>
                            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-2">Physical Size</p>
                            <div className="grid grid-cols-2 gap-2">
                              {(["widthMm","heightMm"] as const).map((f) => (
                                <div key={f} className="space-y-1">
                                  <label className="text-[10px] text-muted-foreground">{f === "widthMm" ? "Width (mm)" : "Height (mm)"}</label>
                                  <input type="number" step="1" min="0" value={area[f]}
                                    onChange={(e) => patchArea(area._key, { [f]: parseFloat(e.target.value) || 0 })}
                                    className="w-full h-8 px-2 rounded border border-input bg-background text-sm focus:outline-none" />
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </TabsContent>

              {/* ── LAYERS ─────────────────────────────────────────── */}
              <TabsContent value="layers" className="mt-0 space-y-3">
                {!selectedAreaKey && (
                  <div className="rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 p-3 text-xs text-amber-700">
                    Select a print area first, then add Text or Image layers via the toolbar
                  </div>
                )}

                {/* Text properties */}
                {podSelectedId && podActiveType === "text" && (
                  <PanelCard title="Text Properties">
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <label className="text-xs text-muted-foreground">Font</label>
                        <select value={tProps.fontFamily} onChange={(e) => applyT({ fontFamily: e.target.value })}
                          className="w-full h-8 text-sm border border-input rounded px-2 bg-background focus:outline-none">
                          {GOOGLE_FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-muted-foreground">Size — {tProps.fontSize}px</label>
                        <Slider min={8} max={200} step={1} value={[tProps.fontSize]} onValueChange={([v]) => applyT({ fontSize: v })} />
                      </div>
                      <div className="flex gap-2">
                        <div className="flex-1 space-y-1"><label className="text-xs text-muted-foreground">Color</label>
                          <input type="color" value={tProps.fill} onChange={(e) => applyT({ fill: e.target.value })} className="w-full h-8 rounded border border-input cursor-pointer" /></div>
                        <div className="flex-1 space-y-1"><label className="text-xs text-muted-foreground">Opacity {Math.round(tProps.opacity * 100)}%</label>
                          <Slider min={0} max={1} step={0.01} value={[tProps.opacity]} onValueChange={([v]) => applyT({ opacity: v })} /></div>
                      </div>
                      <div className="flex gap-1">
                        <button onClick={() => applyT({ fontWeight: tProps.fontWeight === "bold" ? "normal" : "bold" })} className={cn("flex-1 h-8 rounded border text-xs flex items-center justify-center gap-1", tProps.fontWeight === "bold" ? "border-[var(--primary)] bg-primary/10 text-[var(--primary)]" : "border-border hover:bg-muted")}><Bold size={13} /> Bold</button>
                        <button onClick={() => applyT({ fontStyle: tProps.fontStyle === "italic" ? "normal" : "italic" })} className={cn("flex-1 h-8 rounded border text-xs flex items-center justify-center gap-1", tProps.fontStyle === "italic" ? "border-[var(--primary)] bg-primary/10 text-[var(--primary)]" : "border-border hover:bg-muted")}><Italic size={13} /> Italic</button>
                      </div>
                      <div className="flex gap-1">
                        {(["left","center","right"] as const).map((a) => (
                          <button key={a} onClick={() => applyT({ textAlign: a })} className={cn("flex-1 h-8 rounded border text-xs flex items-center justify-center", tProps.textAlign === a ? "border-[var(--primary)] bg-primary/10 text-[var(--primary)]" : "border-border hover:bg-muted")}>
                            {a === "left" ? <AlignLeft size={13} /> : a === "center" ? <AlignCenter size={13} /> : <AlignRight size={13} />}
                          </button>
                        ))}
                      </div>
                      <div className="space-y-1"><label className="text-xs text-muted-foreground">Letter Spacing</label><Slider min={-50} max={300} step={1} value={[tProps.charSpacing]} onValueChange={([v]) => applyT({ charSpacing: v })} /></div>
                    </div>
                  </PanelCard>
                )}

                {/* Image properties */}
                {podSelectedId && podActiveType === "image" && (
                  <PanelCard title="Image Properties">
                    <div className="space-y-3">
                      <div className="space-y-1"><label className="text-xs text-muted-foreground">Opacity {Math.round(iProps.opacity * 100)}%</label><Slider min={0} max={1} step={0.01} value={[iProps.opacity]} onValueChange={([v]) => applyI({ opacity: v })} /></div>
                      <div className="flex gap-2">
                        <button onClick={() => applyI({ flipX: !iProps.flipX })} className={cn("flex-1 h-8 rounded border text-xs flex items-center justify-center gap-1", iProps.flipX ? "border-[var(--primary)] bg-primary/10 text-[var(--primary)]" : "border-border hover:bg-muted")}><FlipHorizontal size={13} /> Flip H</button>
                        <button onClick={() => applyI({ flipY: !iProps.flipY })} className={cn("flex-1 h-8 rounded border text-xs flex items-center justify-center gap-1", iProps.flipY ? "border-[var(--primary)] bg-primary/10 text-[var(--primary)]" : "border-border hover:bg-muted")}><FlipVertical size={13} /> Flip V</button>
                      </div>
                    </div>
                  </PanelCard>
                )}

                {/* Layer behaviour */}
                {podSelectedId && selectedMeta && (
                  <PanelCard title="Layer Behaviour" sub="Controls what customers can edit on this layer">
                    <div className="space-y-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={selectedMeta.isCustomizable} onChange={(e) => patchMeta(podSelectedId, { isCustomizable: e.target.checked })} className="rounded accent-[var(--primary)]" />
                        <span className="text-sm">Customer-editable</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={selectedMeta.isRequired} onChange={(e) => patchMeta(podSelectedId, { isRequired: e.target.checked })} className="rounded accent-[var(--primary)]" />
                        <span className="text-sm">Required (must be filled)</span>
                      </label>
                    </div>
                  </PanelCard>
                )}

                {/* Layer list */}
                {podLayers.length === 0 ? (
                  <div className="rounded-lg border-2 border-dashed border-border py-10 text-center text-muted-foreground">
                    <Layers size={26} className="mx-auto opacity-30 mb-2" />
                    <p className="text-sm font-medium">No layers yet</p>
                    <p className="text-xs mt-1">Select a print area → Add Text / Add Image</p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {podLayers.map((l) => (
                      <div key={l.id}
                        className={cn("group flex items-center gap-2 rounded-md border px-3 py-2 cursor-pointer transition-colors", podSelectedId === l.id ? "border-[var(--primary)] bg-primary/5" : "border-border hover:bg-muted/30")}
                        onClick={() => { const obj = getPodObj(l.id); if (!obj) return; fabricRef.current?.setActiveObject(obj); fabricRef.current?.requestRenderAll(); syncSel(obj); }}>
                        {l.type === "text" ? <Type size={14} className="text-blue-500 shrink-0" /> : <ImageIcon size={14} className="text-emerald-500 shrink-0" />}
                        <input value={l.name}
                          onChange={(e) => setPodLayers((p) => p.map((pl) => pl.id === l.id ? { ...pl, name: e.target.value } : pl))}
                          className="flex-1 min-w-0 text-sm bg-transparent focus:outline-none" onClick={(e) => e.stopPropagation()} />
                        {l.isCustomizable && <span className="text-[9px] text-blue-500 border border-blue-200 rounded px-1 shrink-0">editable</span>}
                        {l.isRequired    && <span className="text-[9px] text-amber-600 border border-amber-200 rounded px-1 shrink-0">required</span>}
                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={(e) => { e.stopPropagation(); podMove(l.id, -1); }} className="h-6 w-6 rounded hover:bg-muted flex items-center justify-center text-muted-foreground"><ChevronUp size={12} /></button>
                          <button onClick={(e) => { e.stopPropagation(); podMove(l.id,  1); }} className="h-6 w-6 rounded hover:bg-muted flex items-center justify-center text-muted-foreground"><ChevronDown size={12} /></button>
                          <button onClick={(e) => { e.stopPropagation(); podDuplicate(l.id); }} className="h-6 w-6 rounded hover:bg-muted flex items-center justify-center text-muted-foreground"><Copy size={12} /></button>
                          <button onClick={(e) => { e.stopPropagation(); podToggleVis(l.id); }} className="h-6 w-6 rounded hover:bg-muted flex items-center justify-center text-muted-foreground">{l.visible ? <Eye size={12} /> : <EyeOff size={12} />}</button>
                          <button onClick={(e) => { e.stopPropagation(); podDelete(l.id); }} className="h-6 w-6 rounded hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-destructive"><XIcon size={12} /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
            </div>
          </Tabs>
        </aside>
      </main>
    </div>
  );
}

// ─── Layout helpers ───────────────────────────────────────────────────────────
function PanelCard({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-card shadow-sm overflow-hidden">
      <div className="p-4 border-b border-border bg-muted/5">
        <h2 className="text-sm font-semibold">{title}</h2>
        {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}
function PanelField({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>;
}
