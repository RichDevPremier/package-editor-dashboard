"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { fabric } from "fabric";
import { api } from "@/lib/api";
import {
  Product, ProductSide, ProductStatus, ProductType,
  PrintArea, SizeVariant, CustomizationLayer, LayerType,
} from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter,
} from "@/components/ui/sheet";
import Viewer from "@/components/viewer";
import {
  ArrowLeft, Plus, Trash2, Pencil, Save, Package, Layers, Ruler,
  Palette, Box, Image as ImageIcon, CheckCircle2, Loader2,
  MousePointer2, Square, Type, LayoutTemplate, Bold, Italic,
  AlignLeft, AlignCenter, AlignRight, FlipHorizontal, FlipVertical,
  Copy, Eye, EyeOff, ChevronUp, ChevronDown, X as XIcon, Sparkles,
  PanelLeft, Upload, RotateCcw, Maximize2, Minimize2, Move, RotateCw, ZoomIn, ZoomOut, MonitorPlay, Settings2,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

// ─── Constants ────────────────────────────────────────────────────────────────
const CANVAS_W = 800;
const CANVAS_H = 600;
const CANVAS_BG = "transparent";
const STATUS_OPTIONS = Object.values(ProductStatus);
const STATUS_STYLE: Record<ProductStatus, string> = {
  [ProductStatus.DRAFT]: "bg-amber-100 text-amber-800 border-amber-200",
  [ProductStatus.PUBLISHED]: "bg-emerald-100 text-emerald-800 border-emerald-200",
  [ProductStatus.ARCHIVED]: "bg-zinc-100 text-zinc-800 border-zinc-200",
};
const SIDE_PRESETS = ["Front", "Back", "Left", "Right", "Top", "Bottom"];
const GOOGLE_FONTS = ["Inter","Roboto","Open Sans","Lato","Montserrat","Poppins","Nunito","Raleway","Playfair Display","Dancing Script","Pacifico","Bebas Neue","Anton","Oswald","Lobster"];
const uid = () => `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

// ─── Local types ──────────────────────────────────────────────────────────────
type Mode = "select" | "draw_area";
type LayerMeta = { id: string; name: string; type: "text" | "image"; visible: boolean; printAreaId: string; dbId?: string };
type TextProps = { fontFamily: string; fontSize: number; fill: string; fontWeight: "normal"|"bold"; fontStyle: "normal"|"italic"; textAlign: "left"|"center"|"right"; charSpacing: number; lineHeight: number; opacity: number };
type ImgProps  = { opacity: number; flipX: boolean; flipY: boolean };

// ─── Helper components ────────────────────────────────────────────────────────
function SectionCard({ title, desc, children, action }: { title: string; desc: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="bg-card rounded-lg border border-border shadow-sm overflow-hidden mb-4">
      <div className="p-4 border-b border-border bg-muted/5 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
        </div>
        {action && <div>{action}</div>}
      </div>
      <div className="p-4 bg-background">{children}</div>
    </div>
  );
}

async function uploadToMinIO(file: File): Promise<string> {
  const { fileUrl } = await api.uploadMultipart("/uploads", file);
  return fileUrl as string;
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function ProductBuildPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  // ── Core state ──────────────────────────────────────────────────────────────
  const [product, setProduct] = useState<Product | null>(null);
  const productRef = useRef<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // ── Overview form ──────────────────────────────────────────────────────────
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<ProductStatus>(ProductStatus.DRAFT);
  const [widthMm, setWidthMm] = useState(0);
  const [heightMm, setHeightMm] = useState(0);
  const [lengthMm, setLengthMm] = useState(0);

  // ── Sides state ─────────────────────────────────────────────────────────────
  const [activeSideId, setActiveSideId] = useState<string | null>(null);
  const activeSideRef = useRef<string | null>(null);
  const [addSideOpen, setAddSideOpen] = useState(false);
  const [newSideName, setNewSideName] = useState("Front");
  const [newSideDims, setNewSideDims] = useState({ widthMm: 100, heightMm: 100, bleedMm: 3, safetyMm: 3 });
  const [addingSide, setAddingSide] = useState(false);
  const [uploadingMockup, setUploadingMockup] = useState(false);
  const [uploadingThumbnail, setUploadingThumbnail] = useState(false);
  const [applyingTemplate, setApplyingTemplate] = useState(false);

  // ── Print guides (bleed / safety) ───────────────────────────────────────────
  const [showBleed, setShowBleed] = useState(true);
  const [showSafety, setShowSafety] = useState(true);
  const showBleedRef = useRef(true);
  const showSafetyRef = useRef(true);
  // Tooltip state for guide legend
  const [guideTooltip, setGuideTooltip] = useState<"bleed"|"safety"|null>(null);

  // ── Canvas ──────────────────────────────────────────────────────────────────
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fabricRef = useRef<fabric.Canvas | null>(null);
  const [mode, setMode] = useState<Mode>("select");
  const modeRef = useRef<Mode>("select");
  const [canvasReady, setCanvasReady] = useState(false);

  // ── POD Layers ──────────────────────────────────────────────────────────────
  const podFileInput = useRef<HTMLInputElement>(null);
  const [podLayers, setPodLayers] = useState<LayerMeta[]>([]);
  const podLayersRef = useRef<LayerMeta[]>([]);
  const [podSelectedId, setPodSelectedId] = useState<string | null>(null);
  const [podActiveType, setPodActiveType] = useState<"text"|"image"|null>(null);
  const [activePrintAreaId, setActivePrintAreaId] = useState<string | null>(null);
  const activePaRef = useRef<string | null>(null);
  const [tProps, setTProps] = useState<TextProps>({ fontFamily:"Inter", fontSize:40, fill:"#1a1a1a", fontWeight:"bold", fontStyle:"normal", textAlign:"center", charSpacing:0, lineHeight:1.16, opacity:1 });
  const [iProps, setIProps] = useState<ImgProps>({ opacity:1, flipX:false, flipY:false });

  // ── Print area sheet ──────────────────────────────────────────────────────
  const [paSheetOpen, setPaSheetOpen] = useState(false);
  const [editingPa, setEditingPa] = useState<PrintArea | null>(null);
  const [paForm, setPaForm] = useState({ name:"", x:"0.1", y:"0.1", width:"0.8", height:"0.8", rotation:"0" });

  const [livePreviewUrl, setLivePreviewUrl] = useState<string>("");

  // Keep refs in sync
  useEffect(() => { productRef.current = product; }, [product]);
  useEffect(() => { podLayersRef.current = podLayers; }, [podLayers]);
  useEffect(() => { activeSideRef.current = activeSideId; }, [activeSideId]);
  useEffect(() => { activePaRef.current = activePrintAreaId; }, [activePrintAreaId]);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { showBleedRef.current = showBleed; }, [showBleed]);
  useEffect(() => { showSafetyRef.current = showSafety; }, [showSafety]);

  // ── Derived helpers ─────────────────────────────────────────────────────────
  const activeSide = product?.sides?.find((s) => s.id === activeSideId) ?? null;
  const sidePrintAreas = activeSide?.printAreas ?? [];

  // ─── Canvas helpers ──────────────────────────────────────────────────────────
  const getPaBounds = (paId: string, canvas: fabric.Canvas) => {
    const CW = canvas.width!, CH = canvas.height!;
    const paRect = canvas.getObjects("rect").find(
      (o) => (o as any).isPrintArea && (o as any).id === paId
    ) as fabric.Rect | undefined;
    if (paRect) {
      const sx = paRect.scaleX ?? 1, sy = paRect.scaleY ?? 1;
      const w = (paRect.width ?? 0) * sx, h = (paRect.height ?? 0) * sy;
      const l = paRect.left ?? 0, t = paRect.top ?? 0;
      if (w > 5 && h > 5) return { left:l, top:t, width:w, height:h, cx:l+w/2, cy:t+h/2 };
    }
    const prod = productRef.current;
    const pa = prod?.sides?.flatMap((s) => s.printAreas ?? []).find((p) => p.id === paId)
      ?? prod?.printAreas?.find((p) => p.id === paId);
    if (!pa) return { left:0, top:0, width:CW, height:CH, cx:CW/2, cy:CH/2 };
    return { left: pa.x*CW, top: pa.y*CH, width: pa.width*CW, height: pa.height*CH, cx:(pa.x+pa.width/2)*CW, cy:(pa.y+pa.height/2)*CH };
  };

  const podClip = (obj: fabric.Object, canvas: fabric.Canvas, paId: string) => {
    const b = getPaBounds(paId, canvas);
    (obj as any).clipPath = new fabric.Rect({ left:b.left, top:b.top, width:b.width, height:b.height, absolutePositioned:true });
  };

  const getPodObj = (lid: string) => fabricRef.current?.getObjects().find((o) => (o as any)._podLid === lid);

  // ─── Draw print area rects on canvas ────────────────────────────────────────
  const drawPrintAreaRects = useCallback((areas: PrintArea[], canvas: fabric.Canvas) => {
    const CW = canvas.width ?? CANVAS_W;
    const CH = canvas.height ?? CANVAS_H;
    const currentActivePa = activePaRef.current;
    areas.forEach((pa) => {
      const r = new fabric.Rect({
        left:   pa.x * CW,
        top:    pa.y * CH,
        width:  pa.width * CW,
        height: pa.height * CH,
        angle:  pa.rotation,
        fill:   currentActivePa === pa.id ? "rgba(0,128,96,0.25)" : "rgba(100,120,255,0.12)",
        stroke: currentActivePa === pa.id ? "#008060" : "#6366f1",
        strokeWidth: 2,
        strokeDashArray: [6, 4],
        cornerColor: "#008060",
        cornerStrokeColor: "#fff",
        cornerStyle: "circle",
        transparentCorners: false,
        hasBorders: true,
        selectable: true,
        evented: true,
      });
      (r as any).id = pa.id;
      (r as any).isPrintArea = true;
      canvas.add(r);
    });
    canvas.requestRenderAll();
  }, []);

  // ─── Draw bleed / safety / trim guide lines ──────────────────────────────────
  const drawGuideLines = useCallback((side: ProductSide, canvas: fabric.Canvas, bleedOn: boolean, safetyOn: boolean) => {
    // Remove old guides
    canvas.getObjects().filter((o) => (o as any)._isGuide).forEach((o) => canvas.remove(o));

    const wMm   = side.widthMm  ?? 100;
    const hMm   = side.heightMm ?? 100;
    const bMm   = side.bleedMm  ?? 3;
    const sMm   = side.safetyMm ?? 3;
    const CW = canvas.width!;
    const CH = canvas.height!;

    // Canvas represents the full bleed area: (wMm + 2*bMm) × (hMm + 2*bMm)
    const totalW = wMm + 2 * bMm;
    const totalH = hMm + 2 * bMm;
    const scaleX = CW / totalW;
    const scaleY = CH / totalH;
    const bleedPxX = bMm * scaleX;
    const bleedPxY = bMm * scaleY;
    const safetyPxX = sMm * scaleX;
    const safetyPxY = sMm * scaleY;

    // ── Bleed guide: outer blue solid rectangle (the trim / cut edge) ──────────
    if (bleedOn) {
      const trimRect = new fabric.Rect({
        left: bleedPxX, top: bleedPxY,
        width: CW - 2 * bleedPxX, height: CH - 2 * bleedPxY,
        fill: "transparent",
        stroke: "#2563eb",
        strokeWidth: 1.5,
        strokeDashArray: [6, 4],
        selectable: false, evented: false, hoverCursor: "default",
      });
      (trimRect as any)._isGuide = "bleed";
      canvas.add(trimRect);
    }

    // ── Safety guide: inner green dashed rectangle ─────────────────────────────
    if (safetyOn) {
      const safetyRect = new fabric.Rect({
        left:   bleedPxX + safetyPxX,
        top:    bleedPxY + safetyPxY,
        width:  CW - 2 * (bleedPxX + safetyPxX),
        height: CH - 2 * (bleedPxY + safetyPxY),
        fill: "transparent",
        stroke: "#10b981",
        strokeWidth: 1,
        strokeDashArray: [4, 3],
        selectable: false, evented: false, hoverCursor: "default",
      });
      (safetyRect as any)._isGuide = "safety";
      canvas.add(safetyRect);
    }

    // Push guides below design layers but above mockup
    canvas.getObjects().filter((o) => (o as any)._isGuide).forEach((o) => canvas.sendToBack(o));
    canvas.getObjects().filter((o) => (o as any).isPrintArea).forEach((o) => canvas.sendToBack(o));
    canvas.getObjects().filter((o) => (o as any).isTemplateBg).forEach((o) => canvas.sendToBack(o));
    canvas.requestRenderAll();
  }, []);

  // ─── Re-draw guides when toggles change ─────────────────────────────────────
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas || !activeSide) return;
    drawGuideLines(activeSide, canvas, showBleed, showSafety);
  }, [showBleed, showSafety, activeSideId, drawGuideLines]);

  // ─── Render a side onto the canvas ──────────────────────────────────────────
  const renderSide = useCallback((side: ProductSide, canvas: fabric.Canvas) => {
    // Clear all objects and restore a clean canvas
    canvas.clear();
    (canvas as any).backgroundColor = CANVAS_BG;
    canvas.setWidth(CANVAS_W);
    canvas.setHeight(CANVAS_H);

    const areas = side.printAreas ?? [];

    const afterMockup = () => {
      // Restore canvas layers from saved JSON
      const saved = side.canvasJson;
      if (saved?.objects?.length) {
        const designObjs = saved.objects.filter((o: any) => !o.isPrintArea && !o.isTemplateBg);
        fabric.util.enlivenObjects(designObjs, (enlivened: fabric.Object[]) => {
          const metas: LayerMeta[] = [];
          enlivened.forEach((obj) => {
            const lid = (obj as any)._podLid as string | undefined;
            if (!lid) return;
            const paId = (obj as any)._podPaId as string | undefined;
            if (paId) podClip(obj, canvas, paId);
            canvas.add(obj);
            metas.push({
              id: lid, name: (obj instanceof fabric.IText ? "Text Layer" : "Image Layer"),
              type: obj instanceof fabric.IText ? "text" : "image",
              visible: true, printAreaId: paId ?? "",
            });
          });
          setPodLayers(metas);
          podLayersRef.current = metas;
          // Push areas to back
          canvas.getObjects("rect").filter((o) => (o as any).isPrintArea).forEach((o) => canvas.sendToBack(o));
          canvas.requestRenderAll();
        }, "fabric", (o: any, obj: fabric.Object) => {
          if (o._podLid)  (obj as any)._podLid  = o._podLid;
          if (o._podPaId) (obj as any)._podPaId = o._podPaId;
        });
      } else {
        setPodLayers([]);
        podLayersRef.current = [];
      }
      drawPrintAreaRects(areas, canvas);
      drawGuideLines(side, canvas, showBleedRef.current, showSafetyRef.current);
    };

    // Remove mockup from customize config per user request
    if (activeSideId) {
      setTimeout(() => setLivePreviewUrl(canvas.toDataURL({ format: "png", multiplier: 1 })), 200);
      afterMockup();
    }
  }, [drawPrintAreaRects, drawGuideLines]);

  // ─── 1. Load product ─────────────────────────────────────────────────────────
  useEffect(() => {
    api.get(`/products/${id}`).then((data: Product) => {
      setProduct(data);
      setName(data.name);
      setDescription(data.description ?? "");
      setStatus(data.status);
      setWidthMm(data.widthMm ?? 0);
      setHeightMm(data.heightMm ?? 0);
      setLengthMm(data.lengthMm ?? 0);

      const firstSide = data.sides?.[0] ?? null;
      if (firstSide) {
        setActiveSideId(firstSide.id);
        activeSideRef.current = firstSide.id;
        const firstPa = firstSide.printAreas?.[0];
        if (firstPa) { setActivePrintAreaId(firstPa.id); activePaRef.current = firstPa.id; }
      }
    })
    .catch(() => toast.error("Failed to load product."))
    .finally(() => setLoading(false));
  }, [id]);

  // ─── 2. Init Fabric canvas (once) ───────────────────────────────────────────
  useEffect(() => {
    if (!canvasRef.current || product?.productType !== ProductType.TWO_D) return;

    const canvas = new fabric.Canvas(canvasRef.current, {
      width: CANVAS_W, height: CANVAS_H,
      backgroundColor: CANVAS_BG,
      preserveObjectStacking: true,
    });
    fabricRef.current = canvas;
    setCanvasReady(true);

    // Canvas events
    const generatePreview = () => {
      // Small timeout to ensure rendering is complete
      setTimeout(() => {
        if (!fabricRef.current) return;
        const cvs = fabricRef.current;
        
        // Hide guides and print areas
        const hiddenObjects: fabric.Object[] = [];
        cvs.getObjects().forEach((o: any) => {
          if ((o.isPrintArea || o._isGuide) && o.visible) {
            o.visible = false;
            hiddenObjects.push(o);
          }
        });
        
        cvs.renderAll(); // Force sync render to apply invisibility
        
        // Capture clean design
        setLivePreviewUrl(cvs.toDataURL({ format: "png", multiplier: 1 }));
        
        // Restore
        hiddenObjects.forEach(o => { o.visible = true; });
        cvs.renderAll(); // Force sync render to restore
      }, 50);
    };

    canvas.on("selection:created", (e) => onSelect(e.selected?.[0]));
    canvas.on("selection:updated", (e) => onSelect(e.selected?.[0]));
    canvas.on("selection:cleared", () => { setPodSelectedId(null); setPodActiveType(null); });
    canvas.on("object:modified", generatePreview);
    canvas.on("object:added", generatePreview);
    canvas.on("object:removed", generatePreview);

    // Area label overlay
    canvas.on("after:render", () => {
      const ctx = canvas.getContext();
      const prod = productRef.current;
      if (!prod) return;
      canvas.getObjects().forEach((obj) => {
        if (!(obj as any).isPrintArea || !obj.visible) return;
        const paId = (obj as any).id as string;
        const allAreas = [
          ...(prod.sides?.flatMap((s) => s.printAreas ?? []) ?? []),
          ...(prod.printAreas ?? []),
        ];
        const pa = allAreas.find((p) => p.id === paId);
        if (!pa) return;
        const sx = (obj as any).scaleX ?? 1;
        const l = (obj as any).left ?? 0, t = (obj as any).top ?? 0;
        const txt = pa.name;
        ctx.save();
        ctx.font = "bold 11px sans-serif";
        const tw = ctx.measureText(txt).width;
        ctx.fillStyle = "rgba(0,128,96,0.85)";
        const bx=l+6, by=t+6, bw=tw+8, bh=18, r=4;
        ctx.beginPath();
        ctx.moveTo(bx+r,by); ctx.lineTo(bx+bw-r,by); ctx.arcTo(bx+bw,by,bx+bw,by+r,r);
        ctx.lineTo(bx+bw,by+bh-r); ctx.arcTo(bx+bw,by+bh,bx+bw-r,by+bh,r);
        ctx.lineTo(bx+r,by+bh); ctx.arcTo(bx,by+bh,bx,by+bh-r,r);
        ctx.lineTo(bx,by+r); ctx.arcTo(bx,by,bx+r,by,r);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
        ctx.fillText(txt, bx+4, by+bh/2+1);
        ctx.restore();
      });
    });

    // Object move constraint
    canvas.on("object:moving", (e) => {
      const obj = e.target as any;
      if (!obj?._podLid || !obj._podPaId) return;
      const b = getPaBounds(obj._podPaId, canvas);
      if (!b || b.width < 1) return;
      const oW = (obj.width??0)*(obj.scaleX??1), oH = (obj.height??0)*(obj.scaleY??1);
      if (obj.originX === "center") {
        obj.left = Math.min(b.left+b.width-oW/2, Math.max(b.left+oW/2, obj.left??0));
        obj.top  = Math.min(b.top+b.height-oH/2, Math.max(b.top+oH/2, obj.top??0));
      } else {
        obj.left = Math.min(b.left+b.width-oW, Math.max(b.left, obj.left??0));
        obj.top  = Math.min(b.top+b.height-oH, Math.max(b.top, obj.top??0));
      }
      obj.setCoords();
    });

    return () => { canvas.dispose(); fabricRef.current = null; setCanvasReady(false); };
  }, [product?.id, product?.productType]);

  // ─── 3. Render active side whenever activeSideId or canvas changes ────────────
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas || !canvasReady || !activeSide) return;
    renderSide(activeSide, canvas);
  }, [activeSideId, canvasReady, renderSide]);

  // ─── 4. Drawing mode for new print areas ────────────────────────────────────
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas || product?.productType !== ProductType.TWO_D) return;
    let isDrawing = false, origX = 0, origY = 0;
    let tempRect: fabric.Rect | null = null;

    const onDown = (o: fabric.IEvent) => {
      if (modeRef.current !== "draw_area") return;
      isDrawing = true;
      const p = canvas.getPointer(o.e);
      origX = p.x; origY = p.y;
      tempRect = new fabric.Rect({ left:origX, top:origY, width:0, height:0, fill:"rgba(99,102,241,0.15)", stroke:"#6366f1", strokeWidth:2, strokeDashArray:[5,5], selectable:false });
      canvas.add(tempRect);
    };
    const onMove = (o: fabric.IEvent) => {
      if (!isDrawing || !tempRect) return;
      const p = canvas.getPointer(o.e);
      if (p.x < origX) tempRect.set({ left: p.x });
      if (p.y < origY) tempRect.set({ top: p.y });
      tempRect.set({ width: Math.abs(p.x-origX), height: Math.abs(p.y-origY) });
      canvas.renderAll();
    };
    const onUp = async () => {
      if (!isDrawing || !tempRect) return;
      isDrawing = false;
      if ((tempRect.width ?? 0) < 10 || (tempRect.height ?? 0) < 10) {
        canvas.remove(tempRect); tempRect = null; setMode("select"); return;
      }
      const CW = canvas.width!, CH = canvas.height!;
      const normX = Math.max(0, Math.min(1, (tempRect.left ?? 0) / CW));
      const normY = Math.max(0, Math.min(1, (tempRect.top ?? 0) / CH));
      const normW = Math.min(1-normX, (tempRect.width ?? 0) / CW);
      const normH = Math.min(1-normY, (tempRect.height ?? 0) / CH);
      canvas.remove(tempRect); tempRect = null;
      setMode("select");

      const sideId = activeSideRef.current;
      if (!sideId) { toast.error("Select a side first."); return; }
      const side = productRef.current?.sides?.find((s) => s.id === sideId);
      const existingCount = side?.printAreas?.length ?? 0;
      const paName = `Print Area ${existingCount + 1}`;
      try {
        const created: PrintArea = await api.post(`/products/${id}/print-areas`, {
          name: paName, x: normX, y: normY, width: normW, height: normH, rotation: 0, sideId,
        });
        setProduct((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            sides: prev.sides?.map((s) =>
              s.id === sideId
                ? { ...s, printAreas: [...(s.printAreas ?? []), { ...created, customizationLayers:[] }] }
                : s
            ),
          };
        });
        // Draw the new area rect
        const r = new fabric.Rect({
          left: normX*CW, top: normY*CH, width: normW*CW, height: normH*CH,
          fill:"rgba(0,128,96,0.2)", stroke:"#008060", strokeWidth:2, strokeDashArray:[6,4],
          cornerColor:"#008060", cornerStyle:"circle", transparentCorners:false, selectable:true, evented:true,
        });
        (r as any).id = created.id; (r as any).isPrintArea = true;
        canvas.add(r);
        setActivePrintAreaId(created.id); activePaRef.current = created.id;
        canvas.requestRenderAll();
        toast.success(`Print area "${paName}" created.`);
      } catch { toast.error("Failed to create print area."); }
    };

    canvas.on("mouse:down", onDown);
    canvas.on("mouse:move", onMove);
    canvas.on("mouse:up",   onUp);
    canvas.defaultCursor = mode === "draw_area" ? "crosshair" : "default";
    canvas.getObjects().forEach((o) => {
      if ((o as any).isPrintArea) { o.selectable = mode !== "draw_area"; o.evented = mode !== "draw_area"; }
    });
    return () => { canvas.off("mouse:down", onDown); canvas.off("mouse:move", onMove); canvas.off("mouse:up", onUp); };
  }, [mode, canvasReady, id]);

  // ─── Canvas selection sync ───────────────────────────────────────────────────
  function onSelect(obj: any) {
    if (!obj) return;
    if (obj.isPrintArea && obj.id) {
      setActivePrintAreaId(obj.id);
      activePaRef.current = obj.id;
      const canvas = fabricRef.current;
      if (canvas) {
        canvas.getObjects("rect").filter((r) => (r as any).isPrintArea).forEach((r) => {
          r.set({ fill: (r as any).id === obj.id ? "rgba(0,128,96,0.25)" : "rgba(100,120,255,0.12)" });
        });
        canvas.requestRenderAll();
      }
    }
    if (obj._podLid) {
      setPodSelectedId(obj._podLid);
      if (obj instanceof fabric.IText) {
        setPodActiveType("text");
        setTProps({ fontFamily:obj.fontFamily??"Inter", fontSize:(obj as any).fontSize??40, fill:String(obj.fill??"#1a1a1a"), fontWeight:obj.fontWeight==="bold"?"bold":"normal", fontStyle:obj.fontStyle==="italic"?"italic":"normal", textAlign:((obj.textAlign??"left") as any), charSpacing:(obj as any).charSpacing??0, lineHeight:(obj as any).lineHeight??1.16, opacity:(obj as any).opacity??1 });
      } else if (obj instanceof fabric.Image) {
        setPodActiveType("image");
        setIProps({ opacity:(obj as any).opacity??1, flipX:!!(obj as any).flipX, flipY:!!(obj as any).flipY });
      } else setPodActiveType(null);
    }
  }

  // ─── Save canvas JSON for the active side ────────────────────────────────────────
  const saveCurrentSideCanvas = async () => {
    const canvas = fabricRef.current;
    if (!canvas || !activeSideId) return;
    // Include _isGuide in serialisation so we can exclude guides below
    const json = canvas.toJSON(["_podLid","_podPaId","isPrintArea","isTemplateBg","_isGuide"]);
    // Keep only real design layers — exclude print area rects, mockup bg, and guide lines
    const designJson = { ...json, objects: json.objects.filter((o: any) => o._podLid && !o._isGuide) };
    await api.patch(`/products/${id}/sides/${activeSideId}`, { canvasJson: designJson });
  };

  // ─── Save all (canvas + product overview) ─────────────────────────────────────
  const saveDesign = async () => {
    if (!product) return;
    setSaving(true);
    try {
      // 1. Save canvas state for the currently active side
      await saveCurrentSideCanvas();
      // 2. Save product overview fields
      await api.patch(`/products/${id}`, {
        name, description, status,
        widthMm, heightMm, lengthMm,
      });
      setProduct((p) => p ? { ...p, name, description, status, widthMm, heightMm, lengthMm } : p);
      toast.success("Saved.");
    } catch {
      toast.error("Save failed.");
    } finally {
      setSaving(false);
    }
  };

  // ─── Side operations ─────────────────────────────────────────────────────────
  const switchSide = async (sideId: string) => {
    // Save current canvas JSON before switching
    if (activeSideId && fabricRef.current) await saveCurrentSideCanvas();
    setActiveSideId(sideId);
    activeSideRef.current = sideId;
    const side = product?.sides?.find((s) => s.id === sideId);
    const firstPa = side?.printAreas?.[0];
    setActivePrintAreaId(firstPa?.id ?? null);
    activePaRef.current = firstPa?.id ?? null;
    setPodLayers([]);
    podLayersRef.current = [];
    setPodSelectedId(null); setPodActiveType(null);
  };

  const addSide = async () => {
    if (!newSideName.trim()) return;
    setAddingSide(true);
    try {
      const created: ProductSide = await api.post(`/products/${id}/sides`, {
        name: newSideName.trim(),
        sortOrder: product?.sides?.length ?? 0,
        widthMm:  newSideDims.widthMm,
        heightMm: newSideDims.heightMm,
        bleedMm:  newSideDims.bleedMm,
        safetyMm: newSideDims.safetyMm,
      });
      const newSide = { ...created, printAreas: [] };
      setProduct((p) => p ? { ...p, sides: [...(p.sides ?? []), newSide] } : p);
      setAddSideOpen(false);
      setNewSideName("Front");
      setNewSideDims({ widthMm: 100, heightMm: 100, bleedMm: 3, safetyMm: 3 });
      await switchSide(created.id);
      toast.success(`Side "${created.name}" added.`);
    } catch { toast.error("Failed to add side."); }
    finally { setAddingSide(false); }
  };

  const deleteSide = async (sideId: string) => {
    if ((product?.sides?.length ?? 0) <= 1) { toast.error("Need at least one side."); return; }
    try {
      await api.delete(`/products/${id}/sides/${sideId}`);
      // Compute remaining sides here (not from stale closure)
      let nextSideId: string | null = null;
      setProduct((p) => {
        if (!p) return p;
        const remaining = (p.sides ?? []).filter((s) => s.id !== sideId);
        nextSideId = remaining[0]?.id ?? null;
        return { ...p, sides: remaining };
      });
      if (activeSideId === sideId && nextSideId) {
        await switchSide(nextSideId);
      }
      toast.success("Side deleted.");
    } catch { toast.error("Failed to delete side."); }
  };

  // ─── Mockup upload per side ──────────────────────────────────────────────────
  const uploadMockup = async (file: File, sideId?: string) => {
    const targetSideId = sideId ?? activeSideId;
    if (!targetSideId) return;
    setUploadingMockup(true);
    try {
      const url = await uploadToMinIO(file);
      await api.patch(`/products/${id}/sides/${targetSideId}`, { mockupUrl: url });
      setProduct((p) => p ? {
        ...p, sides: p.sides?.map((s) => s.id === targetSideId ? { ...s, mockupUrl: url } : s),
      } : p);
      toast.success("Mockup uploaded.");
      // If it's the active side, reload canvas background using fresh ref data
      if (targetSideId === activeSideId && fabricRef.current) {
        const freshSide = productRef.current?.sides?.find((s) => s.id === targetSideId);
        if (freshSide) renderSide({ ...freshSide, mockupUrl: url }, fabricRef.current);
      }
    } catch { toast.error("Failed to upload mockup."); }
    finally { setUploadingMockup(false); }
  };

  // ─── Product thumbnail / mockup upload ──────────────────────────────────────
  const uploadProductImage = async (file: File, field: "thumbnailUrl" | "mockupUrl") => {
    if (field === "thumbnailUrl") setUploadingThumbnail(true);
    try {
      const url = await uploadToMinIO(file);
      await api.patch(`/products/${id}`, { [field]: url });
      setProduct((p) => p ? { ...p, [field]: url } : p);
      toast.success(field === "thumbnailUrl" ? "Thumbnail updated." : "Product mockup updated.");
    } catch { toast.error("Upload failed."); }
    finally { if (field === "thumbnailUrl") setUploadingThumbnail(false); }
  };

  // ─── POD: Add Text ───────────────────────────────────────────────────────────
  const podAddText = () => {
    const canvas = fabricRef.current; if (!canvas) return;
    if (!activePrintAreaId) { toast.error("Select a print area first."); return; }
    const b = getPaBounds(activePrintAreaId, canvas);
    if (!b || b.width < 5) { toast.error("Print area not on canvas."); return; }
    const lid = uid();
    const fontSize = Math.min(72, Math.max(24, Math.round(b.height * 0.15)));
    const t = new fabric.IText("Your Text", { left:b.cx, top:b.cy, originX:"center", originY:"center", fontFamily:"Inter", fontSize, fill:"#1a1a1a", fontWeight:"bold", textAlign:"center" } as any);
    (t as any)._podLid = lid; (t as any)._podPaId = activePrintAreaId;
    podClip(t, canvas, activePrintAreaId);
    canvas.add(t); canvas.setActiveObject(t); canvas.requestRenderAll();
    const meta: LayerMeta = { id:lid, name:"Text Layer", type:"text", visible:true, printAreaId:activePrintAreaId };
    setPodLayers((p) => [meta, ...p]); podLayersRef.current = [meta, ...podLayersRef.current];
    setPodSelectedId(lid); setPodActiveType("text");
    setTProps((p) => ({ ...p, fontSize, fontFamily:"Inter", fill:"#1a1a1a", fontWeight:"bold", textAlign:"center" }));
  };

  // ─── POD: Add Image ──────────────────────────────────────────────────────────
  const podOnFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file || !fabricRef.current) return;
    if (!activePrintAreaId) { toast.error("Select a print area first."); return; }
    const canvas = fabricRef.current;
    const lid = uid(); const paId = activePrintAreaId;
    const reader = new FileReader();
    reader.onload = (ev) => {
      fabric.Image.fromURL(ev.target!.result as string, (img: any) => {
        const b = getPaBounds(paId, canvas);
        const scale = Math.min(b.width*0.8/(img.width||1), b.height*0.8/(img.height||1));
        img.set({ left:b.cx, top:b.cy, originX:"center", originY:"center", scaleX:scale, scaleY:scale });
        (img as any)._podLid = lid; (img as any)._podPaId = paId;
        podClip(img, canvas, paId);
        canvas.add(img); canvas.setActiveObject(img); canvas.requestRenderAll();
        const meta: LayerMeta = { id:lid, name:file.name.replace(/\.[^.]+$/,""), type:"image", visible:true, printAreaId:paId };
        setPodLayers((p) => [meta, ...p]); podLayersRef.current = [meta, ...podLayersRef.current];
        setPodSelectedId(lid); setPodActiveType("image");
        setIProps({ opacity:1, flipX:false, flipY:false });
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // ─── POD: Property helpers ────────────────────────────────────────────────────
  const applyTProp = (patch: Partial<TextProps>) => {
    if (!fabricRef.current || !podSelectedId) return;
    const obj = getPodObj(podSelectedId);
    if (!(obj instanceof fabric.IText)) return;
    obj.set(patch as any); fabricRef.current.requestRenderAll();
    setTProps((p) => ({ ...p, ...patch }));
  };
  const applyIProp = (patch: Partial<ImgProps>) => {
    const obj = getPodObj(podSelectedId ?? ""); if (!obj) return;
    obj.set(patch as any); fabricRef.current?.requestRenderAll();
    setIProps((p) => ({ ...p, ...patch }));
  };
  const podDelete = (lid: string) => {
    const obj = getPodObj(lid); if (obj) fabricRef.current?.remove(obj);
    setPodLayers((p) => p.filter((l) => l.id !== lid));
    if (podSelectedId === lid) { setPodSelectedId(null); setPodActiveType(null); }
    fabricRef.current?.requestRenderAll();
  };
  const podToggleVis = (lid: string) => {
    const obj = getPodObj(lid); if (!obj) return;
    const next = !obj.visible; obj.set({ visible: next });
    fabricRef.current?.requestRenderAll();
    setPodLayers((p) => p.map((l) => l.id === lid ? { ...l, visible:next } : l));
  };
  const podMoveUp   = (lid: string) => { const obj = getPodObj(lid); if(!obj) return; fabricRef.current?.bringForward(obj); fabricRef.current?.requestRenderAll(); setPodLayers((p) => { const i=p.findIndex((l)=>l.id===lid); if(i<=0)return p; const n=[...p];[n[i-1],n[i]]=[n[i],n[i-1]];return n; }); };
  const podMoveDown = (lid: string) => { const obj = getPodObj(lid); if(!obj) return; fabricRef.current?.sendBackwards(obj); fabricRef.current?.requestRenderAll(); setPodLayers((p) => { const i=p.findIndex((l)=>l.id===lid); if(i>=p.length-1)return p; const n=[...p];[n[i],n[i+1]]=[n[i+1],n[i]];return n; }); };
  const podDuplicate = (lid: string) => {
    const obj = getPodObj(lid); if (!obj || !fabricRef.current) return;
    obj.clone((cloned: fabric.Object) => {
      const nl = uid(); (cloned as any)._podLid = nl;
      (cloned as any).left = ((cloned as any).left||0)+20; (cloned as any).top = ((cloned as any).top||0)+20;
      const orig = podLayers.find((l) => l.id === lid);
      (cloned as any)._podPaId = orig?.printAreaId;
      if (orig?.printAreaId) podClip(cloned, fabricRef.current!, orig.printAreaId);
      fabricRef.current!.add(cloned); fabricRef.current!.setActiveObject(cloned); fabricRef.current!.requestRenderAll();
      if (orig) setPodLayers((p) => [{ ...orig, id:nl, name:orig.name+" copy" }, ...p]);
    });
  };


  // ─── Apply design template ─────────────────────────────────────────────────
  const applyTemplate = async () => {
    if (!product?.designTemplateId || !fabricRef.current) return;
    setApplyingTemplate(true);
    try {
      const tpl: any = await api.get(`/design-templates/${product.designTemplateId}`);
      const canvasTabs: Record<string, any> = tpl?.configJson?.canvasTabs ?? {};
      const tplTabs: any[] = tpl?.tabs ?? [];
      if (!tplTabs.length) { toast.info("Template has no tabs configured."); return; }

      let currentSides = product.sides ?? [];

      // Create one side per template tab if product has no sides yet
      if (currentSides.length === 0) {
        for (let i = 0; i < tplTabs.length; i++) {
          const tab = tplTabs[i];
          const created: ProductSide = await api.post(`/products/${id}/sides`, {
            name: tab.name, sortOrder: i,
          });
          // Create print areas for this side
          const areas: PrintArea[] = [];
          for (const tplArea of tab.printAreas ?? []) {
            const pa: PrintArea = await api.post(`/products/${id}/print-areas`, {
              name: tplArea.name, x: tplArea.x??0, y: tplArea.y??0,
              width: tplArea.width??1, height: tplArea.height??1,
              rotation: tplArea.rotation??0, sideId: created.id,
            });
            areas.push(pa);
          }
          currentSides = [...currentSides, { ...created, printAreas: areas }];
        }
        setProduct((p) => p ? { ...p, sides: currentSides } : p);
      }

      // Apply canvas layers for the first tab → first side
      const firstSide = currentSides[0];
      if (!firstSide) return;
      const firstTabKey = Object.keys(canvasTabs)[0];
      const tabJSON = firstTabKey ? canvasTabs[firstTabKey] : null;
      const designObjs = (tabJSON?.objects ?? []).filter((o: any) => !o._isArea && !o._isBg);
      if (!designObjs.length) { toast.info("Template has no design layers."); return; }

      const canvas = fabricRef.current;
      canvas.getObjects().filter((o) => (o as any)._podLid).forEach((o) => canvas.remove(o));

      fabric.util.enlivenObjects(designObjs, (enlivened: fabric.Object[]) => {
        const newLayers: LayerMeta[] = [];
        enlivened.forEach((obj) => {
          const lid = (obj as any)._podLid as string | undefined; if (!lid) return;
          const areaName = (obj as any)._podAKey as string | undefined;
          const matchedPa = firstSide.printAreas?.find((pa) => pa.name === areaName) ?? firstSide.printAreas?.[0];
          if (matchedPa) { (obj as any)._podPaId = matchedPa.id; podClip(obj, canvas, matchedPa.id); }
          canvas.add(obj);
          newLayers.push({ id:lid, name:obj instanceof fabric.IText?"Text Layer":"Image Layer", type:obj instanceof fabric.IText?"text":"image", visible:true, printAreaId:matchedPa?.id??"" });
        });
        canvas.getObjects("rect").filter((o) => (o as any).isPrintArea).forEach((o) => canvas.sendToBack(o));
        setPodLayers(newLayers); podLayersRef.current = newLayers;
        canvas.requestRenderAll();
        toast.success(`Applied ${newLayers.length} layer(s) from template.`);
      }, "fabric", (o: any, obj: fabric.Object) => {
        if (o._podLid)  (obj as any)._podLid  = o._podLid;
        if (o._podAKey) (obj as any)._podAKey = o._podAKey;
      });

      await switchSide(firstSide.id);
    } catch (e) { console.error(e); toast.error("Failed to apply template."); }
    finally { setApplyingTemplate(false); }
  };

  // ─── Print area management ────────────────────────────────────────────────────
  const savePrintArea = async () => {
    const payload = {
      name: paForm.name, x: parseFloat(paForm.x), y: parseFloat(paForm.y),
      width: parseFloat(paForm.width), height: parseFloat(paForm.height),
      rotation: parseFloat(paForm.rotation),
      sideId: activeSideId,
    };
    try {
      if (editingPa) {
        const updated: PrintArea = await api.patch(`/products/${id}/print-areas/${editingPa.id}`, payload);
        setProduct((p) => p ? {
          ...p, sides: p.sides?.map((s) =>
            s.id === activeSideId
              ? { ...s, printAreas: s.printAreas?.map((a) => a.id === updated.id ? updated : a) }
              : s
          ),
        } : p);
        if (fabricRef.current) {
          const rect = fabricRef.current.getObjects("rect").find((o) => (o as any).id === editingPa.id) as fabric.Rect | undefined;
          if (rect) {
            const CW = fabricRef.current.width!, CH = fabricRef.current.height!;
            rect.set({ left:updated.x*CW, top:updated.y*CH, width:updated.width*CW, height:updated.height*CH, angle:updated.rotation });
            fabricRef.current.requestRenderAll();
          }
        }
      } else {
        const created: PrintArea = await api.post(`/products/${id}/print-areas`, payload);
        setProduct((p) => p ? {
          ...p, sides: p.sides?.map((s) =>
            s.id === activeSideId ? { ...s, printAreas: [...(s.printAreas ?? []), created] } : s
          ),
        } : p);
        if (fabricRef.current) drawPrintAreaRects([created], fabricRef.current);
        setActivePrintAreaId(created.id); activePaRef.current = created.id;
      }
      setPaSheetOpen(false);
      toast.success("Print area saved.");
    } catch { toast.error("Failed to save print area."); }
  };

  const deletePrintArea = async (paId: string) => {
    try {
      await api.delete(`/products/${id}/print-areas/${paId}`);
      setProduct((p) => p ? {
        ...p, sides: p.sides?.map((s) => s.id === activeSideId
          ? { ...s, printAreas: s.printAreas?.filter((a) => a.id !== paId) }
          : s
        ),
      } : p);
      if (fabricRef.current) {
        const obj = fabricRef.current.getObjects().find((o) => (o as any).id === paId);
        if (obj) fabricRef.current.remove(obj);
        fabricRef.current.requestRenderAll();
      }
      if (activePrintAreaId === paId) { setActivePrintAreaId(null); activePaRef.current = null; }
      toast.success("Print area deleted.");
    } catch { toast.error("Failed to delete print area."); }
  };

  // ─── Render ────────────────────────────────────────────────────────────────
  if (loading || !product) {
    return <div className="flex h-screen w-full items-center justify-center bg-background"><Loader2 className="animate-spin text-muted-foreground" size={24} /></div>;
  }

  const is2D = product.productType === ProductType.TWO_D;
  const sides = product.sides ?? [];

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background">
      {/* ── HEADER ── */}
      <header className="flex items-center justify-between h-14 px-4 bg-card border-b border-border z-10 shadow-sm shrink-0 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button variant="ghost" size="icon" asChild className="h-8 w-8 shrink-0"><Link href="/products"><ArrowLeft size={15} /></Link></Button>
          <div className="flex flex-col min-w-0">
            <h1 className="text-sm font-semibold tracking-tight flex items-center gap-2 min-w-0">
              <span className="truncate max-w-[160px]">{product.name}</span>
              <Badge className={cn("text-[10px] py-0 shrink-0", STATUS_STYLE[product.status])}>{product.status}</Badge>
              <Badge variant="outline" className="text-[10px] py-0 border-[var(--primary)] text-[var(--primary)] shrink-0">{is2D ? "2D" : "3D"}</Badge>
            </h1>
          </div>
        </div>

        {/* Mode controls (2D only) */}
        {is2D && (
          <div className="flex gap-1 bg-muted/30 p-1 rounded-md border border-border">
            <Button variant={mode==="select"?"secondary":"ghost"} size="sm" className={cn("h-7 px-2 text-xs", mode==="select"&&"bg-background shadow-sm text-[var(--primary)]")} onClick={() => setMode("select")}>
              <MousePointer2 size={13} className="mr-1.5" /> Select
            </Button>
            <Button variant={mode==="draw_area"?"secondary":"ghost"} size="sm" className={cn("h-7 px-2 text-xs", mode==="draw_area"&&"bg-[var(--primary)]/10 text-[var(--primary)] border")} onClick={() => setMode("draw_area")}>
              <Square size={13} className="mr-1.5" /> Draw Area
            </Button>
          </div>
        )}

        {/* Add Text / Add Image (2D only) */}
        {is2D && (
          <div className="flex gap-1">
            <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={podAddText} disabled={!activePrintAreaId}>
              <Type size={12} className="mr-1.5" /> Add Text
            </Button>
            <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => podFileInput.current?.click()} disabled={!activePrintAreaId}>
              <ImageIcon size={12} className="mr-1.5" /> Add Image
            </Button>
          </div>
        )}

        <Button size="sm" onClick={saveDesign} disabled={saving} className="bg-[var(--primary)] hover:bg-[#006e52] text-white shrink-0">
          {saving ? <Loader2 size={13} className="mr-1.5 animate-spin" /> : <Save size={13} className="mr-1.5" />}
          {saving ? "Saving…" : "Save"}
        </Button>
      </header>

      <input ref={podFileInput} type="file" accept="image/*" className="hidden" onChange={podOnFile} />

      {/* ── 3-PANE WORKSPACE ── */}
      <main className="flex flex-1 overflow-hidden">

        {/* ── CENTER: Canvas + Side tabs ── */}
        <section className="flex-1 flex flex-col overflow-hidden bg-[#e8eaed]">
          <div className="flex-1 overflow-auto flex flex-col items-center">

          {/* Side Tabs */}
          {is2D && (
            <div className="flex items-center gap-1 px-4 pt-3 pb-2 w-full max-w-3xl">
              <div className="flex items-center gap-1 overflow-x-auto flex-1">
                {sides.map((side) => (
                  <button
                    key={side.id}
                    onClick={() => switchSide(side.id)}
                    className={cn(
                      "relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-all border",
                      activeSideId === side.id
                        ? "bg-[var(--primary)] text-white border-[var(--primary)] shadow-sm"
                        : "bg-card text-muted-foreground border-border hover:border-[var(--primary)] hover:text-[var(--primary)]"
                    )}
                  >
                    <PanelLeft size={12} />
                    {side.name}
                    {sides.length > 1 && activeSideId === side.id && (
                      <span
                        onClick={(e) => { e.stopPropagation(); deleteSide(side.id); }}
                        className="ml-1 bg-white/20 hover:bg-white/40 rounded-full p-0.5 cursor-pointer"
                      >
                        <XIcon size={9} />
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <Button variant="outline" size="sm" className="h-7 px-2 text-xs shrink-0" onClick={() => setAddSideOpen(true)}>
                <Plus size={12} className="mr-1" /> Add Side
              </Button>
            </div>
          )}


          {/* ── MOCKUP + BRANDING CANVAS (PREVIEW) ── */}
          <div className="flex items-start justify-center p-6 flex-1 w-full gap-8 overflow-x-auto bg-[#e8eaed]">
            
            {/* Card 1: Customize Setting Config (Fabric Canvas) */}
            <div className="flex flex-col shrink-0 bg-white p-4 rounded-xl shadow-md border border-border/80">
              <div className="flex items-center justify-between px-1 mb-3 border-b border-border pb-2">
                <div>
                  <p className="text-[12px] font-bold text-zinc-700 uppercase tracking-wider flex items-center gap-1.5"><Palette size={13} /> Customize setting config</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">Edit dimensions, layers, and print areas</p>
                </div>
                {activeSide && (
                  <div className="flex gap-1">
                    <button
                      onMouseEnter={() => setGuideTooltip("safety")}
                      onMouseLeave={() => setGuideTooltip(null)}
                      onClick={() => setShowSafety((v) => !v)}
                      className={cn("px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-all",
                        showSafety ? "bg-emerald-50 border-emerald-400 text-emerald-700" : "bg-white/60 border-border text-muted-foreground line-through"
                      )}
                    >Safety Area</button>
                    <button
                      onMouseEnter={() => setGuideTooltip("bleed")}
                      onMouseLeave={() => setGuideTooltip(null)}
                      onClick={() => setShowBleed((v) => !v)}
                      className={cn("px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-all",
                        showBleed ? "bg-blue-50 border-blue-400 text-blue-700" : "bg-white/60 border-border text-muted-foreground line-through"
                      )}
                    >Bleed</button>
                  </div>
                )}
              </div>

              {is2D ? (
                <div className="relative bg-white rounded-xl shadow-inner border border-border/40 mt-1">
                  {guideTooltip && (
                    <div className="absolute top-2 right-2 z-30 bg-white border border-border shadow-lg rounded-lg px-3 py-2 text-[11px] w-52 flex items-start gap-2">
                      <div className={cn("w-5 h-5 rounded border-2 shrink-0 mt-0.5", guideTooltip==="safety" ? "border-dashed border-emerald-500" : "border-dashed border-blue-600")} />
                      <p className="text-muted-foreground leading-snug">
                        {guideTooltip==="safety"
                          ? "Fit all essential elements, like text and logos, inside this area to ensure content prints completely."
                          : "Extend background to this edge to ensure full coverage and avoid blank borders during printing."
                        }
                      </p>
                    </div>
                  )}
                  {/* Left ruler */}
                  {activeSide && (activeSide.heightMm ?? 0) > 0 && (
                    <div className="absolute -left-10 top-0 h-full flex flex-col items-center justify-center pointer-events-none" style={{ width: 36 }}>
                      <div className="flex-1 border-l border-b border-zinc-400" style={{ width: 6, marginLeft: 30 }} />
                      <p className="text-[10px] text-zinc-500 font-medium" style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}>
                        {(activeSide.heightMm ?? 0).toFixed(0)} mm
                      </p>
                      <div className="flex-1 border-l border-t border-zinc-400" style={{ width: 6, marginLeft: 30 }} />
                    </div>
                  )}
                  {/* Canvas */}
                  <div className="overflow-hidden rounded-xl"
                    style={{ backgroundImage: "repeating-conic-gradient(#d1d5db 0% 25%,#f3f4f6 0% 50%)", backgroundSize: "16px 16px" }}
                  >
                    <canvas ref={canvasRef} />
                  </div>
                  {/* Bottom ruler */}
                  {activeSide && (activeSide.widthMm ?? 0) > 0 && (
                    <div className="flex items-center justify-center w-full pt-1 pointer-events-none gap-1">
                      <div className="flex-1 h-px bg-zinc-400" />
                      <p className="text-[10px] text-zinc-500 font-medium whitespace-nowrap">{(activeSide.widthMm ?? 0).toFixed(0)} mm</p>
                      <div className="flex-1 h-px bg-zinc-400" />
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-[500px] h-[500px] rounded-xl bg-white shadow-xl flex flex-col items-center justify-center text-muted-foreground gap-3">
                  {product.modelUrl
                    ? <Viewer modelUrl={product.modelUrl} materialProperties={{ color:"#fff", metallic:0.1, roughness:0.8 }} textureUrl={null} onMeshClick={() => {}} />
                    : <><Box size={40} className="opacity-20" /><p className="text-sm">Upload a 3D model in the Overview tab.</p></>
                  }
                </div>
              )}
              
              <div className="flex items-center w-full mt-2 px-1">
                <p className="text-[10px] text-muted-foreground w-full text-center">Double-click text to edit · Drag to move</p>
              </div>
            </div>

            {/* Card 2: Show Mockup + Customize (Live Demo Preview) */}
            {is2D && (
              <div className="flex flex-col shrink-0 bg-white p-4 rounded-xl shadow-md border border-border/80 w-[532px]">
                <div className="flex items-center justify-between px-1 mb-3 border-b border-border pb-2">
                  <div>
                    <p className="text-[12px] font-bold text-zinc-700 uppercase tracking-wider flex items-center gap-1.5"><MonitorPlay size={13} className="text-[var(--primary)]" /> Preview Product</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Show mockup + customize (Admin/Staff View)</p>
                  </div>
                  <Badge variant="outline" className="text-[9px] bg-[var(--primary)]/5 text-[var(--primary)] border-[var(--primary)]/30 pr-1 pl-1">Live <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] ml-1 inline-block animate-pulse"></span></Badge>
                </div>
                
                <div className="relative w-[500px] h-[500px] bg-muted/40 rounded-xl flex items-center justify-center border border-border/50 overflow-hidden shadow-inner mt-1">
                  {activeSide?.mockupUrl ? (
                    <img src={activeSide.mockupUrl} className="absolute inset-0 m-auto w-full h-full object-contain pointer-events-none opacity-95 shadow-sm mix-blend-multiply" alt="Mockup Background" />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none opacity-40">
                      <ImageIcon size={24} className="mb-2" />
                      <p className="text-[11px] font-semibold">No Mockup Image</p>
                    </div>
                  )}
                  {livePreviewUrl && (
                    <img src={livePreviewUrl} className="absolute inset-0 m-auto w-full h-full object-contain pointer-events-none z-10 drop-shadow-sm" style={{ opacity: 0.95 }} alt="Live Customizations Overlay" />
                  )}
                </div>
                <p className="text-[10px] text-muted-foreground text-center mt-3">This realistic view updates instantly as you place items on the canvas.</p>
              </div>
            )}

          </div>   {/* ── end flex wrapper ── */}
          </div>   {/* ── end inner scroll wrapper ── */}

          {/* ── SIDE PREVIEW STRIP ── */}


          {is2D && sides.length > 0 && (
            <div className="w-full border-t border-border/60 bg-[#dfe1e4] px-6 py-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-semibold text-zinc-500 uppercase tracking-widest">All Sides Preview</p>
                <Button variant="ghost" size="sm" className="h-6 px-2 text-[10px] text-muted-foreground" onClick={() => setAddSideOpen(true)}>
                  <Plus size={10} className="mr-1" /> Add Side
                </Button>
              </div>
              <div className="flex gap-3 overflow-x-auto pb-1">
                {sides.map((side, idx) => (
                  <button
                    key={side.id}
                    onClick={() => switchSide(side.id)}
                    className={cn(
                      "group flex flex-col items-center gap-1.5 shrink-0 rounded-xl border-2 p-1.5 transition-all cursor-pointer focus:outline-none",
                      activeSideId === side.id
                        ? "border-[var(--primary)] bg-white shadow-md scale-105"
                        : "border-transparent bg-white/50 hover:border-[var(--primary)]/40 hover:bg-white hover:shadow-sm"
                    )}
                  >
                    {/* Mockup thumbnail */}
                    <div className="relative w-20 h-16 rounded-lg overflow-hidden bg-muted flex items-center justify-center border border-border/60">
                      {side.mockupUrl ? (
                        <img
                          src={side.mockupUrl}
                          className="w-full h-full object-cover"
                          alt={side.name}
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-0.5 opacity-40">
                          <ImageIcon size={18} />
                          <span className="text-[8px]">No mockup</span>
                        </div>
                      )}
                      {/* Active indicator overlay */}
                      {activeSideId === side.id && (
                        <div className="absolute inset-0 ring-2 ring-inset ring-[var(--primary)] rounded-lg pointer-events-none" />
                      )}
                      {/* Side number badge */}
                      <span className="absolute top-1 left-1 bg-black/50 text-white text-[8px] font-bold px-1 py-0.5 rounded">
                        {idx + 1}
                      </span>
                    </div>
                    {/* Side name */}
                    <p className={cn(
                      "text-[10px] font-semibold leading-tight max-w-[80px] text-center truncate transition-colors",
                      activeSideId === side.id ? "text-[var(--primary)]" : "text-zinc-600 group-hover:text-zinc-800"
                    )}>
                      {side.name}
                    </p>
                    {/* Print area count */}
                    <p className="text-[9px] text-zinc-400">
                      {side.printAreas?.length ?? 0} area{(side.printAreas?.length ?? 0) !== 1 ? "s" : ""}
                    </p>
                  </button>
                ))}

                {/* Add side card */}
                <button
                  onClick={() => setAddSideOpen(true)}
                  className="flex flex-col items-center justify-center gap-1.5 shrink-0 rounded-xl border-2 border-dashed border-[var(--primary)]/30 bg-transparent hover:border-[var(--primary)]/70 hover:bg-white/50 transition-all cursor-pointer w-20 h-[92px] focus:outline-none group"
                >
                  <Plus size={18} className="text-[var(--primary)]/40 group-hover:text-[var(--primary)] transition-colors" />
                  <p className="text-[9px] text-[var(--primary)]/50 group-hover:text-[var(--primary)] font-medium transition-colors">Add Side</p>
                </button>
              </div>
            </div>
          )}
        </section>


        {/* ── RIGHT PANEL ── */}
        <aside className="w-[420px] border-l border-border bg-muted/10 shrink-0 flex flex-col z-20 shadow-xl overflow-y-auto">
          <Tabs defaultValue="overview" className="w-full">
            <TabsList className="bg-card w-full h-12 rounded-none border-b border-border justify-start px-2 sticky top-0 z-30">
              {[
                { value:"overview", label:"Overview", icon:<Package size={13} /> },
                { value:"areas",    label:"Print Areas", icon:<Square size={13} /> },
                { value:"layers",   label:"Layers", icon:<Palette size={13} /> },
              ].map((t) => (
                <TabsTrigger key={t.value} value={t.value} className="flex items-center gap-1.5 px-3 text-[11px] uppercase tracking-wider font-semibold data-[state=active]:border-b-2 data-[state=active]:border-[var(--primary)] data-[state=active]:text-[var(--primary)] data-[state=active]:shadow-none rounded-none bg-transparent">
                  {t.icon}{t.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <div className="p-4 bg-background min-h-screen">

              {/* ── OVERVIEW TAB ── */}
              <TabsContent value="overview" className="mt-0 space-y-4">
                {/* Design Template */}
                <SectionCard title="Design Template" desc="Prebuilt design applied to this product.">
                  {product.designTemplate ? (
                    <div className="flex items-center gap-3 mb-3">
                      <div className="size-10 rounded-md border border-border bg-muted flex items-center justify-center shrink-0">
                        {product.designTemplate.thumbnailUrl
                          ? <img src={product.designTemplate.thumbnailUrl} className="size-10 object-cover rounded-md" />
                          : <LayoutTemplate size={18} className="text-muted-foreground/40" />
                        }
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{product.designTemplate.name}</p>
                        <p className="text-xs text-muted-foreground">{(product.designTemplate.tabs??[]).length} tab(s)</p>
                      </div>
                      <Link href={`/design-templates/${product.designTemplateId}`} className="text-xs text-[var(--primary)] hover:underline flex items-center gap-1"><Pencil size={11} />Edit</Link>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground mb-3">ID: {product.designTemplateId}</p>
                  )}
                  {is2D && fabricRef.current && (
                    <Button variant="outline" size="sm" className="w-full h-8 text-xs" disabled={applyingTemplate} onClick={applyTemplate}>
                      {applyingTemplate ? <><Loader2 size={12} className="mr-1.5 animate-spin" />Applying…</> : <><Sparkles size={12} className="mr-1.5 text-amber-500" />Apply Template Design</>}
                    </Button>
                  )}
                </SectionCard>

                {/* Sides Overview */}
                <SectionCard title="Sides" desc={`${sides.length} configured side(s). Click to switch.`} action={
                  <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setAddSideOpen(true)}><Plus size={12} className="mr-1" />Add</Button>
                }>
                  <div className="space-y-1.5">
                    {sides.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No sides yet. Click "Add Side" to start.</p>}
                    {sides.map((side, idx) => (
                      <div key={side.id}>
                        <div onClick={() => switchSide(side.id)} className={cn("flex items-center gap-2.5 p-2 rounded-lg border cursor-pointer transition-all", activeSideId===side.id?"border-[var(--primary)] bg-[var(--primary)]/5":"border-border hover:border-[var(--primary)]/50 hover:bg-muted/30")}>
                          {side.mockupUrl
                            ? <img src={side.mockupUrl} className="w-10 h-8 object-cover rounded border border-border shrink-0" />
                            : <div className="w-10 h-8 rounded border border-dashed border-border bg-muted flex items-center justify-center shrink-0"><ImageIcon size={14} className="text-muted-foreground/40" /></div>
                          }
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold truncate">{side.name}</p>
                            <p className="text-[10px] text-muted-foreground">
                              {(side.widthMm ?? 0) > 0 ? `${side.widthMm}×${side.heightMm} mm · ` : ""}
                              {side.printAreas?.length ?? 0} area(s)
                            </p>
                          </div>
                          {activeSideId === side.id && <Badge className="text-[9px] py-0 bg-[var(--primary)] text-white">Active</Badge>}
                        </div>

                        {/* Inline dimension editor for active side */}
                        {activeSideId === side.id && (
                          <div className="mx-1 mt-1 mb-1 p-2.5 bg-muted/30 rounded-lg border border-border/60 space-y-2">
                            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1"><Ruler size={9} /> Print Dimensions</p>
                            <div className="grid grid-cols-2 gap-1.5">
                              {[
                                ["W (mm)", "widthMm", side.widthMm ?? 100],
                                ["H (mm)", "heightMm", side.heightMm ?? 100],
                              ].map(([lbl, key, val]: any) => (
                                <div key={key} className="space-y-0.5">
                                  <Label className="text-[9px] text-muted-foreground">{lbl}</Label>
                                  <Input type="number" min={1} defaultValue={val} className="h-6 text-[11px] px-1.5"
                                    onBlur={async (e) => {
                                      const v = parseFloat(e.target.value) || 1;
                                      const updated: ProductSide = await api.patch(`/products/${id}/sides/${side.id}`, { [key]: v });
                                      setProduct((p) => p ? { ...p, sides: p.sides?.map((s) => s.id === side.id ? { ...s, [key]: v } : s) } : p);
                                      if (fabricRef.current) drawGuideLines({ ...side, [key]: v }, fabricRef.current, showBleed, showSafety);
                                    }}
                                  />
                                </div>
                              ))}
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <div className="space-y-0.5">
                                <Label className="text-[9px] text-muted-foreground flex items-center gap-1">
                                  <span className="inline-block w-2.5 h-2.5 border border-dashed border-blue-500 rounded-sm" /> Bleed (mm)
                                </Label>
                                <Input type="number" min={0} max={30} step={0.5} defaultValue={side.bleedMm ?? 3} className="h-6 text-[11px] px-1.5"
                                  onBlur={async (e) => {
                                    const v = parseFloat(e.target.value) || 0;
                                    await api.patch(`/products/${id}/sides/${side.id}`, { bleedMm: v });
                                    setProduct((p) => p ? { ...p, sides: p.sides?.map((s) => s.id === side.id ? { ...s, bleedMm: v } : s) } : p);
                                    if (fabricRef.current) drawGuideLines({ ...side, bleedMm: v }, fabricRef.current, showBleed, showSafety);
                                  }}
                                />
                              </div>
                              <div className="space-y-0.5">
                                <Label className="text-[9px] text-muted-foreground flex items-center gap-1">
                                  <span className="inline-block w-2.5 h-2.5 border border-dashed border-emerald-500 rounded-sm" /> Safety (mm)
                                </Label>
                                <Input type="number" min={0} max={30} step={0.5} defaultValue={side.safetyMm ?? 3} className="h-6 text-[11px] px-1.5"
                                  onBlur={async (e) => {
                                    const v = parseFloat(e.target.value) || 0;
                                    await api.patch(`/products/${id}/sides/${side.id}`, { safetyMm: v });
                                    setProduct((p) => p ? { ...p, sides: p.sides?.map((s) => s.id === side.id ? { ...s, safetyMm: v } : s) } : p);
                                    if (fabricRef.current) drawGuideLines({ ...side, safetyMm: v }, fabricRef.current, showBleed, showSafety);
                                  }}
                                />
                              </div>
                            </div>

                            {/* Per-side Mockup */}
                            <Separator className="my-1" />
                            <div className="space-y-1">
                              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1"><ImageIcon size={9} /> Side Mockup / Preview</p>
                              <p className="text-[9px] text-muted-foreground">Background photo shown on this side's canvas.</p>
                              <label className="flex items-center gap-2 rounded-lg border border-dashed border-border hover:border-[var(--primary)]/60 p-1.5 cursor-pointer transition-colors group">
                                {side.mockupUrl
                                  ? <img src={side.mockupUrl} className="w-12 h-10 object-cover rounded border border-border shrink-0" />
                                  : <div className="w-12 h-10 rounded border border-dashed border-border bg-muted flex items-center justify-center shrink-0"><ImageIcon size={14} className="text-muted-foreground/30" /></div>
                                }
                                <div className="flex-1 min-w-0">
                                  {uploadingMockup && activeSideId === side.id
                                    ? <p className="text-[10px] flex items-center gap-1"><Loader2 size={9} className="animate-spin" /> Uploading…</p>
                                    : <p className="text-[10px] font-medium text-[var(--primary)] group-hover:underline">{side.mockupUrl ? "Click to replace mockup" : "Upload mockup photo"}</p>
                                  }
                                </div>
                                <input type="file" accept="image/*" className="hidden"
                                  onChange={(e) => { const f=e.target.files?.[0]; if(f) uploadMockup(f, side.id); e.target.value=""; }}
                                />
                              </label>
                            </div>
                          </div>
                        )}

                      </div>
                    ))}
                  </div>
                </SectionCard>


                {/* Basic Info */}
                <SectionCard title="Basic Info" desc="General product details.">
                  <div className="space-y-3">

                    {/* Thumbnail */}
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Product Thumbnail</Label>
                      <p className="text-[10px] text-muted-foreground">Shown in product listings and catalog.</p>
                      <label className="group relative flex items-center gap-3 rounded-lg border-2 border-dashed border-border hover:border-[var(--primary)]/50 p-2.5 cursor-pointer transition-colors">
                        {product.thumbnailUrl
                          ? <img src={product.thumbnailUrl} className="w-14 h-14 object-cover rounded-md border border-border shrink-0" />
                          : <div className="w-14 h-14 rounded-md border border-dashed border-border bg-muted flex items-center justify-center shrink-0"><ImageIcon size={20} className="text-muted-foreground/30" /></div>
                        }
                        <div className="flex-1 min-w-0">
                          {uploadingThumbnail
                            ? <p className="text-xs flex items-center gap-1"><Loader2 size={11} className="animate-spin" /> Uploading…</p>
                            : <p className="text-xs font-medium text-[var(--primary)]">{product.thumbnailUrl ? "Click to replace" : "Upload thumbnail"}</p>
                          }
                          <p className="text-[10px] text-muted-foreground">PNG, JPG, WebP · Recommended 800×800</p>
                        </div>
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f=e.target.files?.[0]; if(f) uploadProductImage(f, "thumbnailUrl"); e.target.value=""; }} />
                      </label>
                    </div>

                    <Separator />

                    <div className="space-y-1.5">
                      <Label className="text-xs">Name</Label>
                      <Input value={name} onChange={(e) => setName(e.target.value)} className="h-8 text-sm" />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Description</Label>
                      <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="text-sm resize-none" />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Status</Label>
                      <Select value={status} onValueChange={(v) => setStatus(v as ProductStatus)}>
                        <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>{STATUS_OPTIONS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {[["W (mm)", widthMm, setWidthMm], ["H (mm)", heightMm, setHeightMm], ["L (mm)", lengthMm, setLengthMm]].map(([label, val, setter]: any) => (
                        <div key={label} className="space-y-1.5"><Label className="text-xs">{label}</Label><Input type="number" value={val} onChange={(e) => setter(parseFloat(e.target.value)||0)} className="h-8 text-sm" /></div>
                      ))}
                    </div>
                    {!is2D && (
                      <div className="space-y-2 pt-2 border-t">
                        <Label className="text-xs">3D Model</Label>
                        <label className="flex flex-col items-center justify-center w-full rounded-lg border-2 border-dashed p-4 cursor-pointer hover:bg-muted/20 transition-colors">
                          {product.modelUrl ? <><CheckCircle2 size={20} className="text-emerald-600 mb-1" /><p className="text-xs">Model uploaded. Click to replace.</p></> : <><Upload size={20} className="text-muted-foreground/40 mb-1" /><p className="text-xs">Upload .glb / .gltf model</p></>}
                          <input type="file" accept=".glb,.gltf" className="hidden" onChange={async (e) => {
                            const f = e.target.files?.[0]; if (!f) return;
                            try { const url = await uploadToMinIO(f); await api.patch(`/products/${id}`, { modelUrl: url }); setProduct((p) => p ? { ...p, modelUrl: url } : p); toast.success("3D model uploaded."); } catch { toast.error("Upload failed."); }
                          }} />
                        </label>
                      </div>
                    )}
                  </div>
                </SectionCard>
              </TabsContent>

              {/* ── PRINT AREAS TAB ── */}
              <TabsContent value="areas" className="mt-0">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-semibold">{activeSide ? `${activeSide.name} — Print Areas` : "Print Areas"}</p>
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setMode("draw_area")}>
                      <Square size={11} className="mr-1" />Draw
                    </Button>
                    <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => { setEditingPa(null); setPaForm({ name:"", x:"0.1", y:"0.1", width:"0.8", height:"0.8", rotation:"0" }); setPaSheetOpen(true); }}>
                      <Plus size={11} className="mr-1" />Add
                    </Button>
                  </div>
                </div>
                {sidePrintAreas.length === 0 ? (
                  <div className="flex flex-col items-center py-8 text-center text-muted-foreground gap-2">
                    <Square size={28} className="opacity-20" />
                    <p className="text-sm">No print areas on this side.</p>
                    <p className="text-xs">Draw a box on the canvas or click Add.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {sidePrintAreas.map((pa) => (
                      <div key={pa.id} onClick={() => { setActivePrintAreaId(pa.id); activePaRef.current = pa.id; }} className={cn("flex items-center gap-2 p-2.5 rounded-lg border cursor-pointer transition-all text-xs", activePrintAreaId===pa.id ? "border-[var(--primary)] bg-[var(--primary)]/5 text-foreground":"border-border hover:border-[var(--primary)]/50")}>
                        <Square size={14} className="text-[var(--primary)] shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold truncate">{pa.name}</p>
                          <p className="text-muted-foreground text-[10px]">x:{pa.x.toFixed(2)} y:{pa.y.toFixed(2)} {(pa.width*100).toFixed(0)}×{(pa.height*100).toFixed(0)}%</p>
                        </div>
                        <div className="flex gap-0.5">
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={(e) => { e.stopPropagation(); setEditingPa(pa); setPaForm({ name:pa.name, x:String(pa.x), y:String(pa.y), width:String(pa.width), height:String(pa.height), rotation:String(pa.rotation) }); setPaSheetOpen(true); }}><Pencil size={10} /></Button>
                          <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:text-destructive" onClick={(e) => { e.stopPropagation(); deletePrintArea(pa.id); }}><Trash2 size={10} /></Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>

              {/* ── LAYERS TAB ── */}
              <TabsContent value="layers" className="mt-0">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-semibold">Design Layers</p>
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={podAddText} disabled={!activePrintAreaId}><Type size={11} className="mr-1" />Text</Button>
                    <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => podFileInput.current?.click()} disabled={!activePrintAreaId}><ImageIcon size={11} className="mr-1" />Image</Button>
                  </div>
                </div>
                {podLayers.length === 0 ? (
                  <div className="flex flex-col items-center py-8 text-center text-muted-foreground gap-2">
                    <Layers size={28} className="opacity-20" />
                    <p className="text-sm">No layers yet.</p>
                    <p className="text-xs">Select a print area, then add text or image.</p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {podLayers.map((layer) => (
                      <div key={layer.id} onClick={() => { const obj = getPodObj(layer.id); if (obj) { fabricRef.current?.setActiveObject(obj); fabricRef.current?.requestRenderAll(); onSelect(obj); } }} className={cn("flex items-center gap-2 p-2 rounded-lg border cursor-pointer text-xs transition-all", podSelectedId===layer.id?"border-[var(--primary)] bg-[var(--primary)]/5":"border-border hover:border-[var(--primary)]/30")}>
                        {layer.type === "text" ? <Type size={13} className="text-emerald-500 shrink-0" /> : <ImageIcon size={13} className="text-blue-500 shrink-0" />}
                        <p className="flex-1 font-medium truncate">{layer.name}</p>
                        <div className="flex gap-0.5">
                          <Button variant="ghost" size="icon" className="h-5 w-5" onClick={(e) => { e.stopPropagation(); podToggleVis(layer.id); }}>{layer.visible ? <Eye size={9} /> : <EyeOff size={9} />}</Button>
                          <Button variant="ghost" size="icon" className="h-5 w-5" onClick={(e) => { e.stopPropagation(); podMoveUp(layer.id); }}><ChevronUp size={9} /></Button>
                          <Button variant="ghost" size="icon" className="h-5 w-5" onClick={(e) => { e.stopPropagation(); podMoveDown(layer.id); }}><ChevronDown size={9} /></Button>
                          <Button variant="ghost" size="icon" className="h-5 w-5" onClick={(e) => { e.stopPropagation(); podDuplicate(layer.id); }}><Copy size={9} /></Button>
                          <Button variant="ghost" size="icon" className="h-5 w-5 text-destructive" onClick={(e) => { e.stopPropagation(); podDelete(layer.id); }}><Trash2 size={9} /></Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Property panel */}
                {podSelectedId && podActiveType === "text" && (
                  <div className="mt-4 space-y-3 p-3 bg-muted/30 rounded-lg border border-border">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Text Properties</p>
                    <div className="grid grid-cols-2 gap-2">
                      <div><Label className="text-[10px]">Font</Label>
                        <Select value={tProps.fontFamily} onValueChange={(v) => applyTProp({ fontFamily:v })}>
                          <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>{GOOGLE_FONTS.map((f) => <SelectItem key={f} value={f} style={{ fontFamily:f }}>{f}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div><Label className="text-[10px]">Size</Label>
                        <Input type="number" value={tProps.fontSize} onChange={(e) => applyTProp({ fontSize:parseInt(e.target.value)||12 })} className="h-7 text-xs" />
                      </div>
                    </div>
                    <div><Label className="text-[10px]">Color</Label>
                      <div className="flex gap-2 items-center"><input type="color" value={tProps.fill} onChange={(e) => applyTProp({ fill:e.target.value })} className="h-7 w-10 rounded border border-border cursor-pointer" /><Input value={tProps.fill} onChange={(e) => applyTProp({ fill:e.target.value })} className="h-7 text-xs flex-1" /></div>
                    </div>
                    <div className="flex gap-1">
                      <Button size="sm" variant={tProps.fontWeight==="bold"?"default":"outline"} className="h-7 w-7 p-0" onClick={() => applyTProp({ fontWeight:tProps.fontWeight==="bold"?"normal":"bold" })}><Bold size={11} /></Button>
                      <Button size="sm" variant={tProps.fontStyle==="italic"?"default":"outline"} className="h-7 w-7 p-0" onClick={() => applyTProp({ fontStyle:tProps.fontStyle==="italic"?"normal":"italic" })}><Italic size={11} /></Button>
                      <Separator orientation="vertical" className="h-7 mx-1" />
                      <Button size="sm" variant={tProps.textAlign==="left"?"default":"outline"} className="h-7 w-7 p-0" onClick={() => applyTProp({ textAlign:"left" })}><AlignLeft size={11} /></Button>
                      <Button size="sm" variant={tProps.textAlign==="center"?"default":"outline"} className="h-7 w-7 p-0" onClick={() => applyTProp({ textAlign:"center" })}><AlignCenter size={11} /></Button>
                      <Button size="sm" variant={tProps.textAlign==="right"?"default":"outline"} className="h-7 w-7 p-0" onClick={() => applyTProp({ textAlign:"right" })}><AlignRight size={11} /></Button>
                    </div>
                    <div><Label className="text-[10px]">Opacity — {Math.round(tProps.opacity*100)}%</Label>
                      <Slider value={[tProps.opacity*100]} min={10} max={100} step={1} onValueChange={([v]) => applyTProp({ opacity:v/100 })} className="mt-1" />
                    </div>
                  </div>
                )}
                {podSelectedId && podActiveType === "image" && (
                  <div className="mt-4 space-y-3 p-3 bg-muted/30 rounded-lg border border-border">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Image Properties</p>
                    <div><Label className="text-[10px]">Opacity — {Math.round(iProps.opacity*100)}%</Label>
                      <Slider value={[iProps.opacity*100]} min={10} max={100} step={1} onValueChange={([v]) => applyIProp({ opacity:v/100 })} className="mt-1" />
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant={iProps.flipX?"default":"outline"} className="h-7 text-xs flex-1" onClick={() => applyIProp({ flipX:!iProps.flipX })}><FlipHorizontal size={12} className="mr-1" />Flip H</Button>
                      <Button size="sm" variant={iProps.flipY?"default":"outline"} className="h-7 text-xs flex-1" onClick={() => applyIProp({ flipY:!iProps.flipY })}><FlipVertical size={12} className="mr-1" />Flip V</Button>
                    </div>
                  </div>
                )}
              </TabsContent>
            </div>
          </Tabs>
        </aside>
      </main>

      {/* ── ADD SIDE DIALOG ── */}
      <Dialog open={addSideOpen} onOpenChange={setAddSideOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Add Product Side</DialogTitle></DialogHeader>

          {/* Side name presets */}
          <div className="grid grid-cols-3 gap-2 py-1">
            {SIDE_PRESETS.map((s) => (
              <button key={s} onClick={() => setNewSideName(s)} className={cn("px-3 py-2 rounded-lg border text-sm font-medium transition-all", newSideName===s?"border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]":"border-border hover:border-[var(--primary)]/50")}>
                {s}
              </button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Custom Name</Label>
            <Input value={newSideName} onChange={(e) => setNewSideName(e.target.value)} placeholder="e.g. Inside Flap" className="h-8 text-sm" />
          </div>

          <Separator />

          {/* Physical print dimensions */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5"><Ruler size={11} /> Print Dimensions</p>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-[10px] text-muted-foreground">Width (mm)</Label>
                <Input type="number" min={1} value={newSideDims.widthMm} onChange={(e) => setNewSideDims((d) => ({ ...d, widthMm: parseFloat(e.target.value)||1 }))} className="h-8 text-sm" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] text-muted-foreground">Height (mm)</Label>
                <Input type="number" min={1} value={newSideDims.heightMm} onChange={(e) => setNewSideDims((d) => ({ ...d, heightMm: parseFloat(e.target.value)||1 }))} className="h-8 text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-[10px] text-muted-foreground flex items-center gap-1">
                  <span className="inline-block w-3 h-3 border-2 border-dashed border-blue-500 rounded-sm" />
                  Bleed (mm)
                </Label>
                <Input type="number" min={0} max={30} step={0.5} value={newSideDims.bleedMm} onChange={(e) => setNewSideDims((d) => ({ ...d, bleedMm: parseFloat(e.target.value)||0 }))} className="h-8 text-sm" />
                <p className="text-[9px] text-muted-foreground">Background extends to this edge</p>
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] text-muted-foreground flex items-center gap-1">
                  <span className="inline-block w-3 h-3 border-2 border-dashed border-emerald-500 rounded-sm" />
                  Safety (mm)
                </Label>
                <Input type="number" min={0} max={30} step={0.5} value={newSideDims.safetyMm} onChange={(e) => setNewSideDims((d) => ({ ...d, safetyMm: parseFloat(e.target.value)||0 }))} className="h-8 text-sm" />
                <p className="text-[9px] text-muted-foreground">Keep content inside this zone</p>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" size="sm" onClick={() => setAddSideOpen(false)}>Cancel</Button>
            <Button size="sm" disabled={!newSideName.trim() || addingSide} onClick={addSide} className="bg-[var(--primary)] text-white">
              {addingSide ? <Loader2 size={13} className="animate-spin mr-1" /> : <Plus size={13} className="mr-1" />}
              Add Side
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── PRINT AREA SHEET ── */}
      <Sheet open={paSheetOpen} onOpenChange={setPaSheetOpen}>
        <SheetContent side="right" className="w-80">
          <SheetHeader><SheetTitle>{editingPa ? "Edit Print Area" : "Add Print Area"}</SheetTitle></SheetHeader>
          <div className="space-y-3 py-4">
            <div className="space-y-1.5"><Label className="text-xs">Name</Label><Input value={paForm.name} onChange={(e) => setPaForm((p) => ({ ...p, name:e.target.value }))} className="h-8 text-sm" placeholder="e.g. Logo Zone" /></div>
            <p className="text-[10px] text-muted-foreground">Position and size are normalized 0–1 (relative to canvas).</p>
            {[["X", "x"], ["Y", "y"], ["Width", "width"], ["Height", "height"], ["Rotation°", "rotation"]].map(([label, key]) => (
              <div key={key} className="space-y-1.5"><Label className="text-xs">{label}</Label>
                <Input type="number" step="0.01" value={(paForm as any)[key]} onChange={(e) => setPaForm((p) => ({ ...p, [key]:e.target.value }))} className="h-8 text-sm" />
              </div>
            ))}
          </div>
          <SheetFooter>
            <Button variant="ghost" size="sm" onClick={() => setPaSheetOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={savePrintArea} className="bg-[var(--primary)] text-white"><Save size={13} className="mr-1" />Save</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
