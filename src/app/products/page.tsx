"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Product, ProductStatus } from "@/lib/types";

const StatusBadge = ({ status }: { status: ProductStatus }) => {
  const baseClasses =
    "inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium";
  const statusClasses = {
    [ProductStatus.PUBLISHED]: "bg-green-500/10 text-green-400",
    [ProductStatus.DRAFT]: "bg-yellow-500/10 text-yellow-400",
    [ProductStatus.ARCHIVED]: "bg-red-500/10 text-red-400",
  };
  const dotClasses = {
    [ProductStatus.PUBLISHED]: "bg-green-500",
    [ProductStatus.DRAFT]: "bg-yellow-500",
    [ProductStatus.ARCHIVED]: "bg-red-500",
  };

  return (
    <span className={`${baseClasses} ${statusClasses[status]}`}>
      <span className={`size-1.5 rounded-full ${dotClasses[status]}`}></span>
      {status}
    </span>
  );
};

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);

  useEffect(() => {
    const getProducts = async () => {
      try {
        const data = await api.get("/products");
        setProducts(data);
      } catch (error) {
        toast.error("Failed to fetch products.");
      }
    };
    getProducts();
  }, []);

  const handleSelectAll = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.checked) {
      setSelectedProducts(products.map((p) => p.id));
    } else {
      setSelectedProducts([]);
    }
  };

  const handleSelectProduct = (id: string) => {
    setSelectedProducts((prev) =>
      prev.includes(id) ? prev.filter((pId) => pId !== id) : [...prev, id]
    );
  };

  const handleDeleteSelected = async () => {
    try {
      await api.delete("/products", { ids: selectedProducts });
      setProducts(products.filter((p) => !selectedProducts.includes(p.id)));
      setSelectedProducts([]);
      toast.success("Selected products deleted successfully.");
    } catch (error) {
      toast.error("Failed to delete selected products.");
    }
  };

  return (
    <div className="w-full h-full flex flex-col gap-4 rounded-xl bg-card-dark border border-border-dark overflow-hidden">
      <div className="px-6 pt-6 flex flex-col md:flex-row items-start md:items-center gap-4">
        <div className="relative w-full md:flex-1 md:min-w-64">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-text-muted-dark">
            search
          </span>
          <input
            className="form-input flex w-full min-w-0 flex-1 resize-none overflow-hidden rounded-lg text-white focus:outline-0 focus:ring-2 focus:ring-primary/50 border border-border-dark bg-[#192233] focus:border-primary h-10 placeholder:text-text-muted-dark pl-10 pr-3 text-sm font-normal leading-normal"
            placeholder="Search by model name..."
            type="text"
          />
        </div>
        <div className="w-full md:w-auto flex items-center gap-2">
          <button className="flex w-full sm:w-auto items-center justify-center gap-2 h-10 px-4 rounded-lg border border-border-dark bg-[#192233] text-white text-sm hover:bg-[#232f48] transition-colors">
            <span className="material-symbols-outlined text-base">
              filter_list
            </span>
            <span>Filter</span>
          </button>
          <button className="flex w-full sm:w-auto items-center justify-center gap-2 h-10 px-4 rounded-lg border border-border-dark bg-[#192233] text-white text-sm hover:bg-[#232f48] transition-colors">
            <span className="material-symbols-outlined text-base">
              calendar_today
            </span>
            <span>By Creation Date</span>
            <span className="material-symbols-outlined">expand_more</span>
          </button>
        </div>
      </div>
      <div className="px-6 pb-2">
        <div
          className={`flex items-center gap-4 h-10 transition-opacity duration-300 ${
            selectedProducts.length > 0 ? "opacity-100" : "opacity-0"
          }`}
        >
          <p className="text-sm text-text-muted-dark">
            {selectedProducts.length} items selected
          </p>
          <div className="h-6 w-px bg-border-dark"></div>
          <button
            onClick={handleDeleteSelected}
            className="flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-red-500/10 text-red-400 text-sm font-medium hover:bg-red-500/20 transition-colors"
          >
            <span className="material-symbols-outlined text-base">delete</span>
            <span>Delete Selected</span>
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-2">
        <table className="w-full text-left text-sm text-white">
          <thead className="sticky top-0 bg-card-dark/80 backdrop-blur-sm z-10">
            <tr className="border-b border-border-dark">
              <th className="px-4 py-3 font-medium text-text-muted-dark w-12">
                <input
                  type="checkbox"
                  onChange={handleSelectAll}
                  checked={
                    selectedProducts.length === products.length &&
                    products.length > 0
                  }
                  className="form-checkbox rounded border-2 border-border-dark bg-transparent text-primary focus:ring-primary/50 focus:ring-offset-0 focus:ring-2 cursor-pointer"
                />
              </th>
              <th className="px-4 py-3 font-medium text-text-muted-dark">
                Model Name
              </th>
              <th className="px-4 py-3 font-medium text-text-muted-dark">
                Creation Date
              </th>
              <th className="px-4 py-3 font-medium text-text-muted-dark">
                Status
              </th>
              <th className="px-4 py-3 font-medium text-text-muted-dark w-12"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-dark">
            {products.map((product) => (
              <tr
                key={product.id}
                className={`hover:bg-[#192233] transition-colors ${
                  selectedProducts.includes(product.id) ? "selected" : ""
                }`}
              >
                <td className="px-4 py-4">
                  <input
                    type="checkbox"
                    checked={selectedProducts.includes(product.id)}
                    onChange={() => handleSelectProduct(product.id)}
                    className="form-checkbox rounded border-2 border-border-dark bg-transparent text-primary focus:ring-primary/50 focus:ring-offset-0 focus:ring-2 cursor-pointer"
                  />
                </td>
                <td className="px-4 py-4 whitespace-nowrap font-medium">
                  {product.name}
                </td>
                <td className="px-4 py-4 whitespace-nowrap text-text-muted-dark">
                  {new Date(product.createdAt).toLocaleDateString()}
                </td>
                <td className="px-4 py-4 whitespace-nowrap">
                  <StatusBadge status={product.status} />
                </td>
                <td className="px-4 py-4 text-right">
                  <Link
                    href={`/products/${product.id}/edit`}
                    className="p-2 text-text-muted-dark hover:text-white transition-colors"
                  >
                    <span className="material-symbols-outlined text-base">
                      edit
                    </span>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
