"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import type { SkinPaletteId } from "@/lib/types";
import { cn } from "@/lib/utils";

/* ================= Palettes ================= */

interface SkinPalette {
  hair: string;
  hairDark: string;
  skin: string;
  skinDark: string;
  eyeWhite: string;
  eye: string;
  eyeAlt?: string;
  mouth: string;
  torso: "suit" | "hoodie" | "tee" | "parka" | "void" | "camo" | "magma";
  base: string;
  baseDark: string;
  accent: string;
  accent2: string;
  pants: string;
  pantsDark: string;
  shoe: string;
}

export const SKIN_PALETTES: Record<SkinPaletteId, SkinPalette> = {
  suit: {
    hair: "#17171d", hairDark: "#0e0e12", skin: "#e6b489", skinDark: "#c99a72",
    eyeWhite: "#f4f6fb", eye: "#2563eb", mouth: "#a06a4a",
    torso: "suit", base: "#20202a", baseDark: "#14141b", accent: "#f4f6fb", accent2: "#d81f26",
    pants: "#1b1b23", pantsDark: "#121218", shoe: "#0c0c10",
  },
  "crimson-hoodie": {
    hair: "#2b1e15", hairDark: "#1a120c", skin: "#e2a87e", skinDark: "#bd8a64",
    eyeWhite: "#f4f6fb", eye: "#1f2937", eyeAlt: "#dc2626", mouth: "#9c6242",
    torso: "hoodie", base: "#b4232a", baseDark: "#7f161c", accent: "#14151a", accent2: "#d43a41",
    pants: "#15161c", pantsDark: "#0d0e12", shoe: "#e8e8ee",
  },
  steve: {
    hair: "#3a2a1a", hairDark: "#2a1e12", skin: "#c98e5f", skinDark: "#a5744b",
    eyeWhite: "#f4f6fb", eye: "#3b2d8f", mouth: "#8a5a3a",
    torso: "tee", base: "#00a8a8", baseDark: "#077a7a", accent: "#00a8a8", accent2: "#077a7a",
    pants: "#2b3fd4", pantsDark: "#1e2b9e", shoe: "#6b7280",
  },
  alex: {
    hair: "#e07b2a", hairDark: "#b25a1a", skin: "#d9a06b", skinDark: "#b38153",
    eyeWhite: "#f4f6fb", eye: "#2e7d32", mouth: "#96603c",
    torso: "tee", base: "#4a7c2f", baseDark: "#35591f", accent: "#4a7c2f", accent2: "#35591f",
    pants: "#6b4a2a", pantsDark: "#4e3519", shoe: "#9ca3af",
  },
  ender: {
    hair: "#0c0c12", hairDark: "#060608", skin: "#1a1a24", skinDark: "#101018",
    eyeWhite: "#c084fc", eye: "#7c3aed", mouth: "#3b2d5c",
    torso: "void", base: "#14141f", baseDark: "#0a0a12", accent: "#a855f7", accent2: "#6d28d9",
    pants: "#101018", pantsDark: "#08080d", shoe: "#1f1f2e",
  },
  arctic: {
    hair: "#e8d9b0", hairDark: "#c4ad7d", skin: "#f0c39c", skinDark: "#cda07c",
    eyeWhite: "#f4f6fb", eye: "#0284c7", mouth: "#b08156",
    torso: "parka", base: "#dde7f2", baseDark: "#a9bdd4", accent: "#38bdf8", accent2: "#0369a1",
    pants: "#334155", pantsDark: "#1e293b", shoe: "#3b2f2f",
  },
  jungle: {
    hair: "#1d2a1a", hairDark: "#121a10", skin: "#c98e5f", skinDark: "#a5744b",
    eyeWhite: "#f4f6fb", eye: "#3f6212", mouth: "#8a5a3a",
    torso: "camo", base: "#3f6212", baseDark: "#27400b", accent: "#65a30d", accent2: "#1a2e05",
    pants: "#3b2f23", pantsDark: "#241d15", shoe: "#292524",
  },
  nether: {
    hair: "#1c0f0f", hairDark: "#0f0808", skin: "#8a5a4a", skinDark: "#6b4232",
    eyeWhite: "#fb923c", eye: "#ea580c", mouth: "#4a2418",
    torso: "magma", base: "#2a1215", baseDark: "#16090b", accent: "#f97316", accent2: "#7f1d1d",
    pants: "#1a0e10", pantsDark: "#0d0608", shoe: "#0c0c10",
  },
};

/* ================= Pixel helpers ================= */

function faceCells(p: SkinPalette): string[] {
  const { hair, skin, skinDark, eyeWhite, eye, eyeAlt, mouth } = p;
  const rows: string[][] = [];
  rows.push([hair, hair, hair, hair, hair, hair, hair, hair]);
  rows.push([hair, hair, hair, hair, hair, hair, hair, hair]);
  rows.push([hair, hair, skin, skin, skin, skin, hair, hair]);
  const rightEye = eyeAlt ?? eye;
  rows.push([hair, skin, eyeWhite, eye, rightEye, eyeWhite, skin, skin]);
  rows.push([skin, skin, skin, skinDark, skinDark, skin, skin, skin]);
  rows.push([skin, skin, skin, mouth, mouth, skin, skin, skin]);
  rows.push([skin, skin, skinDark, skin, skin, skinDark, skin, skin]);
  rows.push([skinDark, skinDark, skinDark, skinDark, skinDark, skinDark, skinDark, skinDark]);
  return rows.flat();
}

function torsoCells(p: SkinPalette): string[] {
  const { base, baseDark, accent, accent2 } = p;
  const grid: string[][] = [];
  for (let r = 0; r < 12; r++) {
    const row: string[] = [];
    for (let c = 0; c < 8; c++) {
      const edge = c === 0 || c === 7;
      let col = edge ? baseDark : base;
      if (p.torso === "suit") {
        const shirt = c === 3 || c === 4;
        if (r >= 1 && shirt) col = accent;
        if (r >= 1 && r <= 2 && c === 3) col = accent2;
        if (r >= 3 && r <= 8 && c === 3) col = accent2;
        if (r === 0) col = baseDark;
        if ((c === 2 || c === 5) && r >= 1 && r <= 4) col = baseDark;
      } else if (p.torso === "hoodie") {
        if (r === 0) col = baseDark;
        if (r >= 2 && r <= 6 && (c === 3 || c === 4)) col = accent;
        if (r >= 9 && c >= 1 && c <= 6) col = accent2;
        if (r === 11) col = baseDark;
      } else if (p.torso === "void") {
        if ((r === 4 || r === 7) && c >= 2 && c <= 5) col = accent;
        if (r === 5 && (c === 1 || c === 6)) col = accent2;
      } else if (p.torso === "parka") {
        if (c === 3 || c === 4) col = accent;
        if (r === 0 || r === 11) col = baseDark;
        if (r >= 8 && (c === 1 || c === 6)) col = accent2;
      } else if (p.torso === "camo") {
        if ((r + c) % 3 === 0) col = accent;
        if ((r * 2 + c) % 5 === 0) col = accent2;
      } else if (p.torso === "magma") {
        if ((r === 3 || r === 6 || r === 9) && c >= 1 && c <= 6 && (r + c) % 2 === 0) col = accent;
        if (r === 5 && c >= 2 && c <= 5) col = accent2;
      }
      row.push(col);
    }
    grid.push(row);
  }
  return grid.flat();
}

function PixelGrid({ cols, cells, className }: { cols: number; cells: string[]; className?: string }) {
  return (
    <div className={cn("grid h-full w-full", className)} style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }} aria-hidden>
      {cells.map((c, i) => (
        <div key={i} style={{ background: c }} />
      ))}
    </div>
  );
}

function shade(hex: string, amt: number): string {
  const n = hex.replace("#", "");
  if (n.length !== 6) return hex;
  const num = parseInt(n, 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + amt));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amt));
  const b = Math.min(255, Math.max(0, (num & 0xff) + amt));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

/* ================= Voxel box ================= */

function VoxelBox({
  w, h, d, u, x, y,
  front, back, side, top, bottom,
  frontNode,
}: {
  w: number; h: number; d: number; u: number; x: number; y: number;
  front: string; back: string; side: string; top: string; bottom: string;
  frontNode?: React.ReactNode;
}) {
  const W = w * u, H = h * u, D = d * u;
  const face = "absolute backface-hidden";
  return (
    <div className="voxel-part absolute" style={{ width: W, height: H, left: x * u, top: y * u }}>
      <div className={face} style={{ inset: 0, transform: `translateZ(${D / 2}px)`, background: front, overflow: "hidden" }}>
        {frontNode}
      </div>
      <div className={face} style={{ inset: 0, transform: `rotateY(180deg) translateZ(${D / 2}px)`, background: back }} />
      <div className={face} style={{ width: D, height: H, left: (W - D) / 2, top: 0, transform: `rotateY(90deg) translateZ(${W / 2}px)`, background: side }} />
      <div className={face} style={{ width: D, height: H, left: (W - D) / 2, top: 0, transform: `rotateY(-90deg) translateZ(${W / 2}px)`, background: side }} />
      <div className={face} style={{ width: W, height: D, left: 0, top: (H - D) / 2, transform: `rotateX(90deg) translateZ(${H / 2}px)`, background: top }} />
      <div className={face} style={{ width: W, height: D, left: 0, top: (H - D) / 2, transform: `rotateX(-90deg) translateZ(${H / 2}px)`, background: bottom }} />
    </div>
  );
}

/* ================= 3D character ================= */

export function VoxelCharacter({
  palette, unit = 8, rotY: controlledY, rotX = -4, interactive = false, onRotate,
}: {
  palette: SkinPaletteId;
  unit?: number;
  rotY?: number;
  rotX?: number;
  interactive?: boolean;
  onRotate?: (y: number) => void;
}) {
  const p = SKIN_PALETTES[palette];
  const [localY, setLocalY] = useState(-16);
  const dragging = useRef(false);
  const lastX = useRef(0);
  const y = controlledY ?? localY;

  const face = useMemo(() => faceCells(p), [p]);
  const torso = useMemo(() => torsoCells(p), [p]);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    if (!interactive) return;
    dragging.current = true;
    lastX.current = e.clientX;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  }, [interactive]);
  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!interactive || !dragging.current) return;
    const dx = e.clientX - lastX.current;
    lastX.current = e.clientX;
    const next = y + dx * 0.6;
    if (controlledY === undefined) setLocalY(next);
    onRotate?.(next);
  }, [interactive, y, controlledY, onRotate]);
  const onPointerUp = useCallback(() => { dragging.current = false; }, []);

  const W = 16 * unit, H = 32 * unit;
  const limbSide = shade(p.base, -28);
  const legFront = `linear-gradient(to bottom, ${p.pants} 0%, ${p.pants} 78%, ${p.shoe} 78%, ${p.shoe} 100%)`;
  const armFront = `linear-gradient(to bottom, ${p.base} 0%, ${p.base} 76%, ${p.skin} 76%, ${p.skin} 100%)`;
  const headSide = `linear-gradient(to bottom, ${p.hair} 0%, ${p.hair} 32%, ${p.skin} 32%, ${p.skin} 88%, ${p.skinDark} 88%)`;

  return (
    <div
      className={cn("voxel-stage select-none", interactive && "cursor-grab touch-none active:cursor-grabbing")}
      style={{ width: W, height: H }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
      role={interactive ? "slider" : "img"}
      aria-label={interactive ? "Drag to rotate character" : "Minecraft character preview"}
      aria-valuenow={interactive ? Math.round(y) : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={interactive ? (e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          const next = y + (e.key === "ArrowRight" ? 12 : -12);
          if (controlledY === undefined) setLocalY(next);
          onRotate?.(next);
        }
      } : undefined}
    >
      <div className="voxel-figure relative" style={{ width: W, height: H, transform: `rotateX(${rotX}deg) rotateY(${y}deg)` }}>
        <VoxelBox w={8} h={8} d={8} u={unit} x={4} y={0}
          front={p.skin} back={p.hair} side={headSide} top={p.hair} bottom={p.skinDark}
          frontNode={<PixelGrid cols={8} cells={face} />} />
        <VoxelBox w={8} h={12} d={4} u={unit} x={4} y={8}
          front={p.base} back={p.baseDark} side={shade(p.base, -24)} top={p.baseDark} bottom={p.baseDark}
          frontNode={<PixelGrid cols={8} cells={torso} />} />
        <VoxelBox w={4} h={12} d={4} u={unit} x={0} y={8}
          front={armFront} back={p.baseDark} side={limbSide} top={p.baseDark} bottom={p.skin} />
        <VoxelBox w={4} h={12} d={4} u={unit} x={12} y={8}
          front={armFront} back={p.baseDark} side={limbSide} top={p.baseDark} bottom={p.skin} />
        <VoxelBox w={4} h={12} d={4} u={unit} x={4} y={20}
          front={legFront} back={p.pantsDark} side={shade(p.pants, -22)} top={p.pants} bottom={p.shoe} />
        <VoxelBox w={4} h={12} d={4} u={unit} x={8} y={20}
          front={legFront} back={p.pantsDark} side={shade(p.pants, -22)} top={p.pants} bottom={p.shoe} />
      </div>
    </div>
  );
}

/* ================= Flat previews ================= */

export function PixelAvatar({ palette, size = 40, className }: { palette: SkinPaletteId; size?: number; className?: string }) {
  const p = SKIN_PALETTES[palette];
  const face = useMemo(() => faceCells(p), [p]);
  return (
    <div className={cn("pixelated overflow-hidden rounded-lg border border-white/10", className)} style={{ width: size, height: size }} aria-hidden>
      <PixelGrid cols={8} cells={face} />
    </div>
  );
}

export function FlatSkinPreview({ palette, className }: { palette: SkinPaletteId; className?: string }) {
  const p = SKIN_PALETTES[palette];
  const face = useMemo(() => faceCells(p), [p]);
  const torso = useMemo(() => torsoCells(p), [p]);
  return (
    <div className={cn("pixelated flex flex-col items-center", className)} aria-hidden>
      <div className="w-16"><div className="aspect-square w-full overflow-hidden rounded-t-[3px]"><PixelGrid cols={8} cells={face} /></div></div>
      <div className="flex w-[104px] items-start justify-center">
        <div className="h-[72px] w-4 rounded-l-[2px]" style={{ background: `linear-gradient(to bottom, ${p.base} 0 76%, ${p.skin} 76% 100%)` }} />
        <div className="h-[72px] w-16"><PixelGrid cols={8} cells={torso} /></div>
        <div className="h-[72px] w-4 rounded-r-[2px]" style={{ background: `linear-gradient(to bottom, ${p.base} 0 76%, ${p.skin} 76% 100%)` }} />
      </div>
      <div className="flex w-16">
        <div className="h-[68px] w-8" style={{ background: `linear-gradient(to bottom, ${p.pants} 0 78%, ${p.shoe} 78% 100%)` }} />
        <div className="h-[68px] w-8" style={{ background: `linear-gradient(to bottom, ${shade(p.pants, -14)} 0 78%, ${shade(p.shoe, -18)} 78% 100%)` }} />
      </div>
    </div>
  );
}

export function HeadAvatar({ name, size = 36, palette }: { name: string; size?: number; palette?: SkinPaletteId }) {
  const palettes: SkinPaletteId[] = ["suit", "crimson-hoodie", "steve", "alex", "ender", "arctic", "jungle", "nether"];
  const pick = useMemo(() => {
    if (palette) return palette;
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % palettes.length;
    return palettes[h];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, palette]);
  return <PixelAvatar palette={pick} size={size} />;
}

export function NameTag({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn("inline-block rounded-md border border-white/15 bg-black/70 px-2.5 py-1 font-pixel text-[12px] font-semibold tracking-wide text-white shadow-lg", className)}>
      {name}
    </span>
  );
}

export function ServerIcon({ name, accent, size = 40 }: { name: string; accent: string; size?: number }) {
  const initials = name.split(/[\s-]+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <div
      className="grid shrink-0 place-items-center rounded-lg border border-white/10 font-extrabold"
      style={{ width: size, height: size, fontSize: size * 0.34, background: `linear-gradient(135deg, ${accent}33, ${accent}11)`, color: accent, textShadow: `0 2px 12px ${accent}55` }}
      aria-hidden
    >
      {initials}
    </div>
  );
}
