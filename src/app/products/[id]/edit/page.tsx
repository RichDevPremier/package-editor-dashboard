"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Viewer from "@/components/viewer";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Product } from "@/lib/types";

type CanvasArea = {
  id: string;
  name: string;
  meshName: string;
};

type MaterialProperties = {
  color: string;
  metallic: number;
  roughness: number;
};

export default function EditProductPage() {
  const router = useRouter();
  const params = useParams();
  const { id } = params;

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedMesh, setSelectedMesh] = useState<string | null>(null);
  const [canvasAreas, setCanvasAreas] = useState<CanvasArea[]>([]);
  const [materialProperties, setMaterialProperties] =
    useState<MaterialProperties>({
      color: "#ffffff",
      metallic: 0,
      roughness: 1,
    });

  useEffect(() => {
    if (id) {
      const fetchProduct = async () => {
        try {
          const data = await api.get(`/products/${id}`);
          setProduct(data);
          if (data.configUrl) {
            const configRes = await fetch(data.configUrl);
            if (configRes.ok) {
              const configData = await configRes.json();
              if (configData.canvasAreas)
                setCanvasAreas(configData.canvasAreas);
              if (configData.materialProperties)
                setMaterialProperties(configData.materialProperties);
            }
          }
        } catch (error) {
          toast.error("Failed to fetch product data.");
        } finally {
          setLoading(false);
        }
      };
      fetchProduct();
    }
  }, [id]);

  const handleMeshClick = (meshName: string) => {
    setSelectedMesh(meshName);
  };

  const addCanvasArea = () => {
    if (
      selectedMesh &&
      !canvasAreas.some((area) => area.meshName === selectedMesh)
    ) {
      const newArea: CanvasArea = {
        id: selectedMesh.toLowerCase().replace(/[^a-z0-9]/g, "-"),
        name: selectedMesh,
        meshName: selectedMesh,
      };
      setCanvasAreas([...canvasAreas, newArea]);
      setSelectedMesh(null);
    }
  };

  const removeCanvasArea = (id: string) => {
    setCanvasAreas(canvasAreas.filter((area) => area.id !== id));
  };

  const handleSaveConfiguration = async () => {
    if (!product) return;

    setIsSaving(true);
    try {
      const configuration = { canvasAreas, materialProperties };
      await api.post(`/products/${product.id}/config`, configuration);
      toast.success("Configuration saved successfully!");
      router.push("/products");
    } catch (error) {
      toast.error("An error occurred while saving.");
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) {
    return <div className="text-white">Loading...</div>;
  }

  if (!product) {
    return <div className="text-white">Product not found.</div>;
  }

  return (
    <div className="flex flex-1 overflow-hidden">
      <div className="flex-1 flex items-center justify-center p-6 bg-surface-1 dark:bg-surface-dark-0 overflow-hidden">
        <div className="relative w-full h-full flex items-center justify-center bg-surface-0 dark:bg-surface-dark-1 rounded-xl border border-surface-3 dark:border-surface-dark-2">
          <Viewer
            modelUrl={product.modelUrl}
            onMeshClick={handleMeshClick}
            materialProperties={materialProperties}
          />
        </div>
      </div>
      <div className="w-[400px] shrink-0 border-l border-surface-3 dark:border-surface-dark-2 flex flex-col bg-surface-0 dark:bg-surface-dark-1">
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold">General Information</h2>
            <p className="text-sm text-content-2 dark:text-content-dark-2">
              Basic model details and file location.
            </p>
          </div>
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-content-1 dark:text-content-dark-1">
                Model Name
              </span>
              <input
                className="form-input flex w-full min-w-0 flex-1 resize-none overflow-hidden rounded-lg text-content-1 dark:text-content-dark-1 focus:outline-0 focus:ring-2 focus:ring-primary/50 border border-surface-3 dark:border-surface-dark-3 bg-surface-0 dark:bg-surface-dark-1 focus:border-primary h-11 placeholder:text-content-3 dark:placeholder:text-content-dark-3 px-3 text-sm font-normal leading-normal"
                value={product.name}
                readOnly
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-content-1 dark:text-content-dark-1">
                Model URL
              </span>
              <input
                className="form-input flex w-full min-w-0 flex-1 resize-none overflow-hidden rounded-lg text-content-1 dark:text-content-dark-1 focus:outline-0 focus:ring-2 focus:ring-primary/50 border border-surface-3 dark:border-surface-dark-3 bg-surface-0 dark:bg-surface-dark-1 focus:border-primary h-11 placeholder:text-content-3 dark:placeholder:text-content-dark-3 px-3 text-sm font-normal leading-normal"
                value={product.modelUrl}
                readOnly
              />
            </label>
          </div>
          <hr className="border-surface-3 dark:border-surface-dark-2" />
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold">Canvas Areas</h2>
            <p className="text-sm text-content-2 dark:text-content-dark-2">
              Define clickable areas for customization.
            </p>
          </div>
          <div className="space-y-3">
            {canvasAreas.map((area) => (
              <div
                key={area.id}
                className="flex items-center justify-between p-3 rounded-lg bg-surface-2 dark:bg-surface-dark-2"
              >
                <p className="text-content-1 dark:text-content-dark-1 text-sm font-medium">
                  {area.name}
                </p>
                <button
                  onClick={() => removeCanvasArea(area.id)}
                  className="text-content-3 dark:text-content-dark-3 hover:text-red-500 transition-colors"
                >
                  <span className="material-symbols-outlined text-base">
                    delete
                  </span>
                </button>
              </div>
            ))}
            <div
              onClick={addCanvasArea}
              className="flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-surface-3 dark:border-surface-dark-3 p-6 text-center cursor-pointer hover:bg-surface-2 dark:hover:bg-surface-dark-2"
            >
              <span className="material-symbols-outlined text-3xl text-content-3 dark:text-content-dark-3">
                add_circle
              </span>
              <p className="text-content-1 dark:text-content-dark-1 text-sm font-medium leading-tight">
                Add new canvas area
              </p>
              <p className="text-content-2 dark:text-content-dark-2 text-xs">
                {selectedMesh
                  ? `Click to add '${selectedMesh}'`
                  : "Click a part on the model first"}
              </p>
            </div>
          </div>
          <hr className="border-surface-3 dark:border-surface-dark-2" />
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold">Material Settings</h2>
            <p className="text-sm text-content-2 dark:text-content-dark-2">
              Adjust the appearance of the base material.
            </p>
          </div>
          <div className="space-y-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-content-1 dark:text-content-dark-1">
                Base Color
              </span>
              <div className="relative">
                <input
                  className="form-input flex w-full min-w-0 flex-1 resize-none overflow-hidden rounded-lg text-content-1 dark:text-content-dark-1 focus:outline-0 focus:ring-2 focus:ring-primary/50 border border-surface-3 dark:border-surface-dark-3 bg-surface-0 dark:bg-surface-dark-1 focus:border-primary h-11 placeholder:text-content-3 dark:placeholder:text-content-dark-3 pl-11 pr-3 text-sm font-normal leading-normal"
                  value={materialProperties.color}
                  onChange={(e) =>
                    setMaterialProperties({
                      ...materialProperties,
                      color: e.target.value,
                    })
                  }
                />
                <input
                  type="color"
                  value={materialProperties.color}
                  onChange={(e) =>
                    setMaterialProperties({
                      ...materialProperties,
                      color: e.target.value,
                    })
                  }
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md border border-surface-3 dark:border-surface-dark-3 cursor-pointer"
                />
              </div>
            </label>
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between items-center">
                <span className="text-sm font-medium text-content-1 dark:text-content-dark-1">
                  Metallic
                </span>
                <span className="text-content-2 dark:text-content-dark-2 text-xs font-mono">
                  {materialProperties.metallic.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={materialProperties.metallic}
                onChange={(e) =>
                  setMaterialProperties({
                    ...materialProperties,
                    metallic: parseFloat(e.target.value),
                  })
                }
                className="w-full h-2 bg-surface-2 dark:bg-surface-dark-2 rounded-lg appearance-none cursor-pointer accent-primary"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between items-center">
                <span className="text-sm font-medium text-content-1 dark:text-content-dark-1">
                  Roughness
                </span>
                <span className="text-content-2 dark:text-content-dark-2 text-xs font-mono">
                  {materialProperties.roughness.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={materialProperties.roughness}
                onChange={(e) =>
                  setMaterialProperties({
                    ...materialProperties,
                    roughness: parseFloat(e.target.value),
                  })
                }
                className="w-full h-2 bg-surface-2 dark:bg-surface-dark-2 rounded-lg appearance-none cursor-pointer accent-primary"
              />
            </div>
          </div>
        </div>
        <div className="p-4 border-t border-surface-3 dark:border-surface-dark-2 flex items-center gap-4">
          <button
            onClick={() => router.push("/products")}
            className="flex flex-1 h-11 items-center justify-center overflow-hidden rounded-lg px-6 bg-surface-2 dark:bg-surface-dark-2 text-content-1 dark:text-content-dark-1 text-sm font-semibold leading-normal hover:bg-surface-3 dark:hover:bg-surface-dark-3 transition-colors"
          >
            <span className="truncate">Discard</span>
          </button>
          <button
            onClick={handleSaveConfiguration}
            disabled={isSaving}
            className="flex flex-1 h-11 items-center justify-center overflow-hidden rounded-lg px-6 bg-primary text-white text-sm font-semibold leading-normal hover:bg-primary/90 disabled:opacity-50"
          >
            <span className="truncate">
              {isSaving ? "Saving..." : "Save Configuration"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
