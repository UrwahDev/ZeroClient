"use client";

import { useEffect, useRef } from "react";
import type { SkinViewer } from "skinview3d";
import { cn } from "@/lib/utils";

export function MinecraftSkinViewer({
  skinUrl,
  className,
  width = 220,
  height = 320,
  interactive = false,
  zoom = 0.82,
  model = "auto-detect",
}: {
  skinUrl: string;
  className?: string;
  width?: number;
  height?: number;
  interactive?: boolean;
  zoom?: number;
  model?: "default" | "slim" | "auto-detect";
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let disposed = false;
    let viewer: SkinViewer | null = null;

    import("skinview3d").then((skinview3d) => {
      if (disposed || !canvasRef.current) return;
      viewer = new skinview3d.SkinViewer({
        canvas: canvasRef.current,
        width,
        height,
        skin: skinUrl,
        model,
        enableControls: interactive,
        zoom,
        fov: 45,
      });
      viewer.autoRotate = false;
      viewer.playerObject.rotation.y = -0.35;
      if (interactive) {
        viewer.controls.enablePan = false;
        viewer.controls.enableZoom = false;
      }
    });

    return () => {
      disposed = true;
      if (viewer) {
        viewer.renderPaused = true;
        viewer.dispose();
      }
    };
  }, [height, interactive, model, skinUrl, width, zoom]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className={cn("block max-w-full [image-rendering:auto]", className)}
      aria-label="3D Minecraft skin preview"
    />
  );
}

export function MinecraftSkinHead({ skinUrl, size = 24, className, onError }: { skinUrl: string; size?: number; className?: string; onError?: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const image = new Image();
    image.onload = () => {
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(image, 8, 8, 8, 8, 0, 0, size, size);
      ctx.drawImage(image, 40, 8, 8, 8, 0, 0, size, size);
    };
    image.onerror = () => onError?.();
    image.crossOrigin = "anonymous";
    image.src = skinUrl;
  }, [onError, size, skinUrl]);

  return <canvas ref={canvasRef} width={size} height={size} className={cn("pixelated rounded-md border border-white/10", className)} aria-hidden />;
}
