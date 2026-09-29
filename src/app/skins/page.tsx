"use client";

import { Check, ChevronDown, Move, Pencil, Plus, Shirt, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { NameTag, VoxelCharacter } from "@/components/minecraft";
import { MinecraftSkinViewer } from "@/components/skin-viewer";
import { ConfirmDialog, GhostButton, Modal, PrimaryButton } from "@/components/ui";
import { useApp } from "@/lib/store";
import type { SavedSkin, SkinPaletteId } from "@/lib/types";
import { cn } from "@/lib/utils";

const PALETTE_CYCLE: SkinPaletteId[] = ["crimson-hoodie", "suit", "steve", "alex", "ender", "arctic", "jungle", "nether"];
function Dropzone() {
  const { addSkin, pushToast } = useApp();
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = (files: FileList | null) => {
    setError("");
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!/^image\/(png|jpeg)$/.test(file.type)) {
      setError("Only PNG or JPG files are supported.");
      pushToast({ kind: "error", title: "Upload failed", description: "Only PNG or JPG skins are supported." });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("File is too large (max 2 MB).");
      pushToast({ kind: "error", title: "Upload failed", description: "Skin files must be smaller than 2 MB." });
      return;
    }
    const palette = PALETTE_CYCLE[Math.floor(Math.random() * PALETTE_CYCLE.length)];
    const name = file.name.replace(/\.(png|jpe?g)$/i, "").replace(/[-_]+/g, " ").slice(0, 24) || "Uploaded Skin";
    const reader = new FileReader();
    reader.onload = () => addSkin(name, palette, String(reader.result), "default");
    reader.onerror = () => pushToast({ kind: "error", title: "Upload failed", description: "Could not read this skin file." });
    reader.readAsDataURL(file);
  };

  return (
    <div className="h-full">
      <button
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files); }}
        aria-label="Upload a new skin"
        className={cn(
          "flex min-h-[238px] w-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed transition-all duration-200",
          dragging ? "border-accent-400 bg-accent-500/10 scale-[1.01]" : "border-white/15 bg-black/20 hover:border-accent-500/50 hover:bg-accent-500/[0.04]"
        )}
      >
        <span className={cn("grid size-11 place-items-center rounded-full border transition-colors", dragging ? "border-accent-400 text-accent-400" : "border-white/15 text-mist-400")}>
          {dragging ? <Upload className="size-5" /> : <Plus className="size-5" />}
        </span>
        <span className="mt-1 text-[13.5px] font-bold text-mist-100">{dragging ? "Drop to upload" : "Add skin"}</span>
        <span className="text-[12px] text-mist-600">Drag and drop</span>
        <input
          ref={inputRef}
          type="file"
          accept=".png,.jpg,.jpeg,image/png,image/jpeg"
          className="hidden"
          aria-hidden
          tabIndex={-1}
          onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }}
        />
      </button>
      {error && <p role="alert" className="mt-1.5 text-center text-[12px] font-medium text-danger-400">{error}</p>}
    </div>
  );
}

function SkinTile({ skin, palette, name, textureUrl, selected, onSelect, onRename, onRemove }: {
  skin?: SavedSkin;
  palette: SkinPaletteId;
  name: string;
  textureUrl?: string;
  selected?: boolean;
  onSelect: () => void;
  onRename?: () => void;
  onRemove?: () => void;
}) {
  return (
    <article className={cn(
      "group relative overflow-hidden rounded-2xl border bg-ink-850/90 transition-all duration-200",
      selected ? "border-accent-500/70 shadow-[0_0_0_1px_rgba(199,24,37,.35),0_18px_42px_rgba(199,24,37,.14)]" : "border-white/[0.09] hover:border-white/20"
    )}>
      <button onClick={onSelect} className="flex min-h-[238px] w-full flex-col items-center justify-end px-3 pb-5 pt-4" aria-label={`Select skin ${name}`} aria-pressed={selected}>
        <div className="-mb-1 mt-auto flex h-[174px] items-end justify-center">
          {textureUrl ? (
            <MinecraftSkinViewer skinUrl={textureUrl} width={160} height={196} zoom={0.84} />
          ) : (
            <VoxelCharacter palette={palette} unit={5.2} rotY={-18} rotX={-5} />
          )}
        </div>
        <p className="mt-4 max-w-full truncate text-center text-[13px] font-black text-mist-100">{name}</p>
      </button>
      {selected && (
        <span className="absolute right-3 top-3 grid size-6 place-items-center rounded-full bg-white text-black">
          <Check className="size-4" strokeWidth={3} />
        </span>
      )}
      {skin && (
        <div className="absolute bottom-3 right-3 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <button onClick={onRename} className="grid size-7 place-items-center rounded-md border border-white/10 bg-black/60 text-mist-400 hover:text-white" aria-label={`Rename ${name}`}><Pencil className="size-3.5" /></button>
          {!selected && <button onClick={onRemove} className="grid size-7 place-items-center rounded-md border border-white/10 bg-black/60 text-mist-400 hover:text-danger-400" aria-label={`Remove ${name}`}><Trash2 className="size-3.5" /></button>}
        </div>
      )}
    </article>
  );
}

export default function SkinsPage() {
  const { activeAccount, skins, selectedSkin, selectSkin, addSkin, removeSkin, renameSkin, pushToast } = useApp();
  const [rotY, setRotY] = useState(-16);
  const [savedOpen, setSavedOpen] = useState(true);
  const [renaming, setRenaming] = useState<SavedSkin | null>(null);
  const [removing, setRemoving] = useState<SavedSkin | null>(null);
  const [editing, setEditing] = useState(false);
  const [model, setModel] = useState("classic");
  const [renameValue, setRenameValue] = useState("");
  const uploadedSkins = skins.filter((skin) => skin.textureUrl);
  const displaySkin = selectedSkin.textureUrl ? selectedSkin : uploadedSkins[0] ?? selectedSkin;

  return (
    <div className="min-h-[calc(100vh-90px)] rounded-2xl border border-white/10 bg-ink-900/60 p-5">
      <div className="grid gap-6 lg:grid-cols-[270px_minmax(0,1fr)]">
        {/* Preview column */}
        <section aria-label="Selected skin preview" className="lg:sticky lg:top-4 lg:self-start">
          <h1 className="text-[26px] font-black tracking-tight text-mist-100">Skin selector</h1>
          <div className="mt-14 flex justify-center">
            <NameTag name={activeAccount.username} />
          </div>
          <div className="mt-8 flex justify-center pb-10 pt-2" aria-hidden={false}>
            {displaySkin.textureUrl ? (
              <MinecraftSkinViewer skinUrl={displaySkin.textureUrl} width={322} height={430} interactive zoom={0.86} model={displaySkin.model === "slim" ? "slim" : "auto-detect"} />
            ) : (
              <VoxelCharacter palette={displaySkin.palette} unit={10.4} rotY={rotY} onRotate={setRotY} interactive />
            )}
          </div>
          <div className="flex items-center justify-center gap-1.5 text-[12.5px] font-medium text-mist-500">
            <Move className="size-4" /> Drag to rotate
          </div>
          <p className="mt-2 text-center text-[13px] font-bold text-mist-100">
            {displaySkin.name}
            <span className="ml-2 inline-flex items-center gap-1 rounded-md border border-accent-500/40 bg-accent-500/10 px-1.5 py-0.5 align-middle text-[10.5px] font-bold text-accent-400">
              <Check className="size-3" strokeWidth={3} /> SELECTED
            </span>
          </p>
          <div className="mt-3 flex justify-center">
            <GhostButton onClick={() => setEditing(true)}>
              <Pencil className="size-4" /> Edit skin
            </GhostButton>
          </div>
        </section>

        {/* Collection column */}
        <section aria-label="Saved skins" className="min-w-0 space-y-6">
          <button
            onClick={() => setSavedOpen((o) => !o)}
            aria-expanded={savedOpen}
            className="flex w-full items-center gap-2 text-left"
          >
            <ChevronDown className={cn("size-5 text-mist-100 transition-transform duration-200", !savedOpen && "-rotate-90")} />
            <h2 className="text-[22px] font-black text-mist-300">Saved skins</h2>
            <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-mist-500">{skins.length}</span>
          </button>

          {savedOpen && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              <Dropzone />
              {uploadedSkins.map((s) => (
                <SkinTile
                  key={s.id}
                  skin={s}
                  palette={s.palette}
                  name={s.name}
                  textureUrl={s.textureUrl}
                  selected={s.selected}
                  onSelect={() => {
                    selectSkin(s.id);
                    pushToast({ kind: "success", title: "Skin selected", description: `“${s.name}” is now your active skin.` });
                  }}
                  onRename={() => { setRenaming(s); setRenameValue(s.name); }}
                  onRemove={() => setRemoving(s)}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Rename */}
      <Modal open={!!renaming} onClose={() => setRenaming(null)} title="Rename skin" description="Give this saved skin a memorable name.">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (renaming && renameValue.trim()) {
              renameSkin(renaming.id, renameValue.trim().slice(0, 24));
              pushToast({ kind: "success", title: "Skin renamed" });
              setRenaming(null);
            }
          }}
          className="flex gap-2"
        >
          <input
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            maxLength={24}
            aria-label="Skin name"
            className="min-h-[40px] flex-1 rounded-lg border border-white/10 bg-black/40 px-3 text-[13.5px] text-mist-100 focus:border-accent-500/60 focus:outline-none"
          />
          <PrimaryButton type="submit">Save</PrimaryButton>
        </form>
      </Modal>

      {/* Remove */}
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={`Remove “${removing?.name}”?`}
        description="This skin will be removed from your saved collection. You can re-upload it at any time."
        confirmLabel="Remove skin"
        danger
        onConfirm={() => {
          if (removing) {
            removeSkin(removing.id);
            pushToast({ kind: "success", title: "Skin removed" });
          }
        }}
      />

      {/* Editor */}
      <Modal open={editing} onClose={() => setEditing(false)} title="Edit skin" description={`Editing “${selectedSkin.name}”. Changes apply to your saved copy.`} wide>
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="flex justify-center rounded-xl border border-white/[0.08] bg-black/30 py-4 sm:w-44 sm:shrink-0">
            {selectedSkin.textureUrl ? (
              <MinecraftSkinViewer skinUrl={selectedSkin.textureUrl} width={150} height={190} zoom={0.8} model={selectedSkin.model === "slim" ? "slim" : "auto-detect"} />
            ) : (
              <VoxelCharacter palette={selectedSkin.palette} unit={4} rotY={rotY} />
            )}
          </div>
          <div className="flex-1 space-y-3">
            <div>
              <span id="model-label" className="mb-1.5 block text-[12.5px] font-semibold text-mist-300">Player model</span>
              <div role="radiogroup" aria-labelledby="model-label" className="grid grid-cols-2 gap-2">
                {(["classic", "slim"] as const).map((m) => (
                  <button
                    key={m}
                    role="radio"
                    aria-checked={model === m}
                    onClick={() => setModel(m)}
                    className={cn(
                      "rounded-lg border px-3 py-2.5 text-[13px] font-bold capitalize transition-colors",
                      model === m ? "border-accent-500/50 bg-accent-500/10 text-accent-400" : "border-white/10 text-mist-400 hover:border-white/20"
                    )}
                  >
                    {m} <span className="block text-[11px] font-medium opacity-70">{m === "classic" ? "4px arms" : "3px arms"}</span>
                  </button>
                ))}
              </div>
            </div>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/[0.08] bg-black/30 px-3 py-2.5 text-[13px] font-semibold text-mist-100">
              Show cape in preview
              <input type="checkbox" defaultChecked className="size-4 accent-[#f5a524]" />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/[0.08] bg-black/30 px-3 py-2.5 text-[13px] font-semibold text-mist-100">
              Auto-apply to active account
              <input type="checkbox" defaultChecked className="size-4 accent-[#f5a524]" />
            </label>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <GhostButton onClick={() => setEditing(false)}>Cancel</GhostButton>
          <PrimaryButton onClick={() => { setEditing(false); pushToast({ kind: "success", title: "Skin updated", description: `${model === "slim" ? "Slim" : "Classic"} model applied to “${selectedSkin.name}”.` }); }}>
            <Shirt className="size-4" /> Apply changes
          </PrimaryButton>
        </div>
      </Modal>
    </div>
  );
}
