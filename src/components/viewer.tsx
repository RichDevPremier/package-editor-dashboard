"use client";

import { Suspense, useEffect } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";
import * as THREE from "three";

type MaterialProperties = {
  color: string;
  metallic: number;
  roughness: number;
};

interface ModelProps {
  url: string;
  onMeshClick: (meshName: string) => void;
  materialProperties: MaterialProperties;
}

function Model({ url, onMeshClick, materialProperties }: ModelProps) {
  const { scene } = useGLTF(url);

  useEffect(() => {
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh && (child as THREE.Mesh).material) {
        const material = (child as THREE.Mesh)
          .material as THREE.MeshStandardMaterial;
        material.color = new THREE.Color(materialProperties.color);
        material.metalness = materialProperties.metallic;
        material.roughness = materialProperties.roughness;
        material.needsUpdate = true;
      }
    });
  }, [scene, materialProperties]);

  return (
    <primitive
      object={scene}
      onClick={(e) => {
        e.stopPropagation();
        if (e.object.name) {
          onMeshClick(e.object.name);
        }
      }}
    />
  );
}

interface ViewerProps {
  modelUrl: string;
  onMeshClick: (meshName: string) => void;
  materialProperties: MaterialProperties;
}

export default function Viewer({
  modelUrl,
  onMeshClick,
  materialProperties,
}: ViewerProps) {
  return (
    <Canvas camera={{ position: [0, 0, 5], fov: 50 }}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 10, 5]} intensity={1} />
      <Suspense fallback={null}>
        <Model
          url={modelUrl}
          onMeshClick={onMeshClick}
          materialProperties={materialProperties}
        />
      </Suspense>
      <OrbitControls />
    </Canvas>
  );
}
