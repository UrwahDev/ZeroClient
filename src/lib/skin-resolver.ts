import type { Account, SavedSkin, SkinPaletteId } from "./types";

export type ResolvedSkinSource = "official" | "launcher" | "default";

export type ResolvedSkin = {
  source: ResolvedSkinSource;
  textureUrl?: string;
  model?: "default" | "slim";
  fallbackPalette: SkinPaletteId;
  debugReason: string;
};

export function getActiveUploadedSkin(skins: SavedSkin[], selectedSkin: SavedSkin): SavedSkin | undefined {
  return selectedSkin.textureUrl ? selectedSkin : skins.find((skin) => skin.textureUrl);
}

function hasVerifiedMinecraftIdentity(account: Account) {
  return account.type === "microsoft" || Boolean(account.uuid);
}

export function resolveSkinForAccount(account: Account, skins: SavedSkin[], selectedSkin: SavedSkin): ResolvedSkin {
  const activeUploadedSkin = getActiveUploadedSkin(skins, selectedSkin);
  const verifiedMinecraft = hasVerifiedMinecraftIdentity(account);
  const isPeraSocialAccount = account.id.startsWith("social-");

  if (!isPeraSocialAccount && verifiedMinecraft) {
    return {
      source: "official",
      textureUrl: account.skinUrl,
      model: account.skinModel,
      fallbackPalette: "steve",
      debugReason: account.skinUrl ? "verified Minecraft profile with official skin" : "verified Minecraft profile with default official skin",
    };
  }

  if (activeUploadedSkin?.textureUrl) {
    return {
      source: "launcher",
      textureUrl: activeUploadedSkin.textureUrl,
      model: activeUploadedSkin.model,
      fallbackPalette: activeUploadedSkin.palette,
      debugReason: isPeraSocialAccount ? "Pera social account uses active launcher skin" : "unregistered/offline account uses active launcher skin",
    };
  }

  return {
    source: "default",
    fallbackPalette: "steve",
    debugReason: isPeraSocialAccount ? "Pera social account has no active launcher skin" : "unregistered/offline account has no active launcher skin",
  };
}

export function debugSkinResolution(account: Account, resolved: ResolvedSkin) {
  if (process.env.NODE_ENV === "production") return;
  // No tokens or credentials are logged here.
  console.debug("[SkinResolver]", {
    account: account.username,
    accountType: account.id.startsWith("social-") ? "Pera Social" : account.type,
    minecraftProfileExists: Boolean(account.uuid || account.type === "microsoft"),
    skinSourceSelected: resolved.source,
    reason: resolved.debugReason,
  });
}
