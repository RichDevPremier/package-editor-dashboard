"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Viewer from "@/components/viewer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Product = {
  id: string;
  name: string;
  modelUrl: string;
  configUrl: string | null;
  thumbnailUrl: string | null;
  createdAt: string;
};

type CanvasArea = {
  id: string;
  name: string;
  meshName: string;
};

export default function EditProductPage() {
  const params = useParams();
  const { id } = params;
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedMesh, setSelectedMesh] = useState<string | null>(null);
  const [canvasAreas, setCanvasAreas] = useState<CanvasArea[]>([]);

  useEffect(() => {
    if (id) {
      const fetchProduct = async () => {
        try {
          const res = await fetch(`http://localhost:3000/products/${id}`);
          if (res.ok) {
            const data = await res.json();
            setProduct(data);
            // TODO: Load existing config from data.configUrl
          } else {
            console.error("Failed to fetch product");
          }
        } catch (error) {
          console.error("Error fetching product:", error);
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

  const updateCanvasAreaName = (id: string, newName: string) => {
    setCanvasAreas(
      canvasAreas.map((area) =>
        area.id === id ? { ...area, name: newName } : area
      )
    );
  };

  const removeCanvasArea = (id: string) => {
    setCanvasAreas(canvasAreas.filter((area) => area.id !== id));
  };

  const handleSaveConfiguration = async () => {
    if (!product) return;

    const configuration = {
      canvasAreas,
      // Add other material settings here in the future
    };

    const res = await fetch(
      `http://localhost:3000/products/${product.id}/config`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(configuration),
      }
    );

    if (res.ok) {
      router.push("/products");
    }
  };

  if (loading) {
    return <div className="container mx-auto py-10">Loading...</div>;
  }

  if (!product) {
    return <div className="container mx-auto py-10">Product not found</div>;
  }

  return (
    <div className="container mx-auto py-10">
      <h1 className="text-2xl font-bold mb-4">Edit Product: {product.name}</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-gray-200 aspect-square rounded-lg">
          <Viewer modelUrl={product.modelUrl} onMeshClick={handleMeshClick} />
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <h3 className="font-semibold mb-2">Selected Mesh</h3>
              <div className="flex items-center gap-4">
                <Input value={selectedMesh || "None"} readOnly />
                <Button onClick={addCanvasArea} disabled={!selectedMesh}>
                  Add Area
                </Button>
              </div>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Canvas Areas</h3>
              <div className="space-y-2">
                {canvasAreas.map((area) => (
                  <div
                    key={area.id}
                    className="flex items-center gap-2 p-2 border rounded-lg"
                  >
                    <Input
                      value={area.name}
                      onChange={(e) =>
                        updateCanvasAreaName(area.id, e.target.value)
                      }
                      className="flex-grow"
                    />
                    <p className="text-sm text-gray-500">({area.meshName})</p>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => removeCanvasArea(area.id)}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
            </div>
            <Button className="w-full" onClick={handleSaveConfiguration}>
              Save Configuration
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
