"use client";

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Viewer from '@/components/viewer';

// Define types to match the expected data structure
type Product = {
  id: string;
  name: string;
  modelUrl: string;
  configUrl: string | null;
};

type Config = {
  materialProperties: any;
  environmentMapUrl: string | null;
};

export default function PublicViewPage() {
  const params = useParams();
  const { id } = params;
  const [product, setProduct] = useState<Product | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (id) {
      const fetchProductData = async () => {
        try {
          const res = await fetch(`http://localhost:3000/products/${id}/public`);
          if (!res.ok) {
            throw new Error('Product not found');
          }
          const productData = await res.json();
          setProduct(productData);

          if (productData.configUrl) {
            const configRes = await fetch(productData.configUrl);
            if (configRes.ok) {
              const configData = await configRes.json();
              setConfig(configData);
            }
          }
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setLoading(false);
        }
      };
      fetchProductData();
    }
  }, [id]);

  if (loading) {
    return <div className="flex items-center justify-center h-screen">Loading...</div>;
  }

  if (error) {
    return <div className="flex items-center justify-center h-screen">{error}</div>;
  }

  if (!product) {
    return <div className="flex items-center justify-center h-screen">Product not found.</div>;
  }

  return (
    <div className="w-full h-screen">
      <Viewer
        modelUrl={product.modelUrl}
        materialProperties={config?.materialProperties || { shininess: 100, reflectivity: 1 }}
        environmentMapUrl={config?.environmentMapUrl || null}
        onMeshClick={() => {}}
      />
    </div>
  );
}
