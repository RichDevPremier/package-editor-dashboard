export enum ProductStatus {
  DRAFT = 'Draft',
  PUBLISHED = 'Published',
  ARCHIVED = 'Archived',
}

export enum ProductType {
  TWO_D = '2D',
  THREE_D = '3D',
}

// ─── Design Templates ────────────────────────────────────────────────────────

export enum TemplateLayerType {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE',
  BACKGROUND = 'BACKGROUND',
  CLIPART = 'CLIPART',
}

export type TemplateLayer = {
  id: string;
  printAreaId: string;
  name: string;
  type: TemplateLayerType;
  sortOrder: number;
  isCustomizable: boolean;
  isRequired: boolean;
  config: Record<string, any> | null;
};

export type TemplatePrintArea = {
  id: string;
  tabId: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  widthMm: number;
  heightMm: number;
  sortOrder: number;
  layers?: TemplateLayer[];
};

export type TemplateTab = {
  id: string;
  templateId: string;
  name: string;
  sortOrder: number;
  printAreas?: TemplatePrintArea[];
};

export type DesignTemplate = {
  id: string;
  name: string;
  description: string | null;
  thumbnailUrl: string | null;
  configJson: Record<string, any> | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  tabs?: TemplateTab[];
};

// ─── Products ────────────────────────────────────────────────────────────────

export type PrintArea = {
  id: string;
  productId: string;
  sideId?: string | null;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  customizationLayers?: CustomizationLayer[];
};

export enum LayerType {
  IMAGE = 'IMAGE',
  TEXT = 'TEXT',
  COLOR = 'COLOR',
  CLIPART = 'CLIPART',
}

export type CustomizationLayer = {
  id: string;
  productId: string;
  printAreaId: string | null;
  name: string;
  type: LayerType;
  sortOrder: number;
  config: Record<string, any> | null;
};

export type SizeVariant = {
  id: string;
  productId: string;
  name: string;
  scaleX: number;
  scaleY: number;
  sortOrder: number;
};

/** One printable face of the product (Front, Back, Left Side, etc.) */
export type ProductSide = {
  id: string;
  productId: string;
  name: string;
  sortOrder: number;
  mockupUrl?: string | null;
  canvasJson?: Record<string, any> | null;
  printAreas?: PrintArea[];
  /** Physical trim dimensions and print margins (mm) */
  widthMm?: number;
  heightMm?: number;
  /** Bleed: background must extend to this edge (typically 3 mm) */
  bleedMm?: number;
  /** Safety: critical content must stay inside this zone (typically 3 mm) */
  safetyMm?: number;
};

export type Product = {
  id: string;
  name: string;
  description: string | null;
  productType: ProductType;
  modelUrl: string | null;
  templateUrl: string | null;
  configUrl: string | null;
  thumbnailUrl: string | null;
  mockupUrl: string | null;
  createdAt: string;
  status: ProductStatus;
  widthMm: number;
  heightMm: number;
  lengthMm: number;
  designTemplateId: string;
  designTemplate?: DesignTemplate;
  sides?: ProductSide[];
  printAreas?: PrintArea[];
  sizeVariants?: SizeVariant[];
  customizationLayers?: CustomizationLayer[];
};
