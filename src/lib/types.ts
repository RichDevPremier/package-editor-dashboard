export enum ProductStatus {
  DRAFT = 'Draft',
  PUBLISHED = 'Published',
  ARCHIVED = 'Archived',
}

export type Product = {
  id: string;
  name: string;
  modelUrl: string;
  configUrl: string | null;
  thumbnailUrl: string | null;
  createdAt: string;
  status: ProductStatus;
};

