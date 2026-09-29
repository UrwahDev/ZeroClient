"use client";

import { useState } from "react";
import { HeadAvatar } from "@/components/minecraft";
import { MinecraftSkinHead } from "@/components/skin-viewer";

type SocialAvatarUser = {
  username: string;
  avatar_url: string | null;
};

export function SocialAvatar({ user, size = 42 }: { user: SocialAvatarUser; size?: number }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const skinUrl = user.avatar_url && failedUrl !== user.avatar_url ? user.avatar_url : null;
  if (skinUrl) {
    return (
      <MinecraftSkinHead
        skinUrl={skinUrl}
        size={size}
        className="shrink-0 rounded-lg"
        onError={() => setFailedUrl(skinUrl)}
      />
    );
  }
  return <HeadAvatar name={user.username} size={size} />;
}
