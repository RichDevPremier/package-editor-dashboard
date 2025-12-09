"use client";

import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";
import * as THREE from "three";

interface ModelProps {
  url: string;
  onMeshClick: (meshName: string) => void;
}

function Model({ url, onMeshClick }: ModelProps) {
  const { scene } = useGLTF(url);

  scene.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      child.userData.originalMaterial = (child as THREE.Mesh).material;
    }
  });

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
}

export default function Viewer({ modelUrl, onMeshClick }: ViewerProps) {
  return (
    <Canvas camera={{ position: [0, 0, 5], fov: 50 }}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 10, 5]} intensity={1} />
      <Suspense fallback={null}>
        <Model url={modelUrl} onMeshClick={onMeshClick} />
      </Suspense>
      <OrbitControls />
    </Canvas>
  );
}
