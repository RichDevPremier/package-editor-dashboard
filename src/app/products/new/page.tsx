"use client";

import { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/api";

export default function NewProductPage() {
  const [modelName, setModelName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const router = useRouter();

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      setFile(acceptedFiles[0]);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "model/gltf-binary": [".glb"],
      "model/gltf+json": [".gltf"],
    },
    maxFiles: 1,
  });

  const handleUpload = async () => {
    if (!file || !modelName) {
      toast.error("Please provide a model name and a file.");
      return;
    }

    setIsUploading(true);
    try {
      const { uploadUrl, fileUrl } = await api.post("/uploads/presigned-url", {
        filename: file.name,
        contentType: file.type,
      });

      await api.upload(uploadUrl, file);

      await api.post("/products", {
        name: modelName,
        modelUrl: fileUrl,
      });

      toast.success("Model uploaded successfully!");
      router.push("/products");
    } catch (error) {
      toast.error("Failed to upload model.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="flex w-full max-w-2xl flex-col gap-8 mx-auto">
      <div className="flex flex-col items-center text-center">
        <h1 className="text-slate-900 dark:text-white text-3xl sm:text-4xl font-bold tracking-tight">
          Add New 3D Model
        </h1>
        <p className="mt-2 text-base text-slate-600 dark:text-slate-400">
          Upload a .glb or .gltf file to create a new product configuration.
        </p>
      </div>
      <div className="flex flex-col gap-6 rounded-xl bg-white dark:bg-slate-900/50 p-6 sm:p-8">
        <div className="flex flex-col gap-6">
          <div>
            <label
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              htmlFor="model-name"
            >
              Model Name
            </label>
            <input
              id="model-name"
              name="model-name"
              type="text"
              placeholder="e.g., Modern Armchair"
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              className="form-input block w-full rounded-lg border-slate-300 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-primary focus:ring-primary dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-primary dark:focus:ring-primary h-11 px-4 text-base"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Model File
            </label>
            <div
              {...getRootProps()}
              className={`flex flex-col items-center justify-center gap-4 rounded-lg border-2 border-dashed  px-6 py-10 cursor-pointer ${
                isDragActive
                  ? "border-primary bg-primary/10"
                  : "border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50"
              }`}
            >
              <input {...getInputProps()} />
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-700">
                <span className="material-symbols-outlined text-2xl text-slate-500 dark:text-slate-400">
                  upload_file
                </span>
              </div>
              <div className="text-center">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  <span className="text-primary">Click to upload</span> or drag
                  and drop
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Supports: .glb, .gltf (max. 50MB)
                </p>
              </div>
            </div>
          </div>
        </div>
        {file && (
          <div className="flex items-center gap-4 rounded-lg bg-slate-100 dark:bg-slate-800 p-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-200 dark:bg-slate-700">
              <span className="material-symbols-outlined text-2xl text-slate-500 dark:text-slate-400">
                view_in_ar
              </span>
            </div>
            <div className="flex-1 overflow-hidden">
              <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                {file.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {Math.round(file.size / 1024)} KB
              </p>
            </div>
            <button
              onClick={() => setFile(null)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
            >
              <span className="material-symbols-outlined text-xl">close</span>
            </button>
          </div>
        )}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end sm:gap-3 gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 mt-2">
          <button
            onClick={() => router.push("/products")}
            className="flex h-11 items-center justify-center overflow-hidden rounded-lg px-6 bg-slate-200 text-slate-900 text-sm font-semibold leading-normal hover:bg-slate-300 dark:bg-slate-700 dark:text-white dark:hover:bg-slate-600"
          >
            <span className="truncate">Cancel</span>
          </button>
          <button
            onClick={handleUpload}
            disabled={isUploading}
            className="flex h-11 items-center justify-center overflow-hidden rounded-lg px-6 bg-primary text-white text-sm font-semibold leading-normal hover:bg-primary/90 disabled:opacity-50"
          >
            <span className="truncate">
              {isUploading ? "Uploading..." : "Upload Model"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
