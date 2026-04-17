"use client";

import { Suspense, useEffect, useMemo } from "react";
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
  textureUrl?: string | null;
}

function Model({ url, onMeshClick, materialProperties, textureUrl }: ModelProps) {
  const { scene } = useGLTF(url);

  const texture = useMemo(() => {
    if (!textureUrl) return null;
    const tex = new THREE.TextureLoader().load(textureUrl);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [textureUrl]);

  useEffect(() => {
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh && (child as THREE.Mesh).material) {
        const material = (child as THREE.Mesh)
          .material as THREE.MeshStandardMaterial;
        material.color = new THREE.Color(materialProperties.color);
        material.metalness = materialProperties.metallic;
        material.roughness = materialProperties.roughness;
        material.map = texture;
        material.needsUpdate = true;
      }
    });
  }, [scene, materialProperties, texture]);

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
  textureUrl?: string | null;
}

export default function Viewer({
  modelUrl,
  onMeshClick,
  materialProperties,
  textureUrl,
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
          textureUrl={textureUrl}
        />
      </Suspense>
      <OrbitControls />
    </Canvas>
  );
}
