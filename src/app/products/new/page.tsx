"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function NewProductPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;

    // 1. Get pre-signed URL from the backend
    const presignedUrlResponse = await fetch(
      "http://localhost:3000/uploads/presigned-url",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ filename: file.name, contentType: file.type }),
      }
    );

    if (!presignedUrlResponse.ok) {
      console.error("Failed to get pre-signed URL");
      return;
    }

    const { uploadUrl, fileUrl } = await presignedUrlResponse.json();

    // 2. Upload the file to S3
    const uploadResponse = await fetch(uploadUrl, {
      method: "PUT",
      body: file,
      headers: {
        "Content-Type": file.type,
      },
    });

    if (!uploadResponse.ok) {
      console.error("Failed to upload file");
      return;
    }

    // 3. Create the product in the database
    const createProductResponse = await fetch(
      "http://localhost:3000/products",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name, modelUrl: fileUrl }),
      }
    );

    if (createProductResponse.ok) {
      router.push("/products");
    }
  };

  return (
    <div className="container mx-auto py-10">
      <Card className="max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Add New Product</CardTitle>
          <CardDescription>
            Enter the details of the new product.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Product Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., White Ceramic Mug"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="modelFile">3D Model File</Label>
              <Input
                id="modelFile"
                type="file"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                accept=".glb,.gltf"
                required
              />
            </div>
            <Button type="submit" disabled={!file || !name}>
              Create Product
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
