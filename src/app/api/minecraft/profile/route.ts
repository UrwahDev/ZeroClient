import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-static";

type MojangProfile = {
  id: string;
  name: string;
};

type SessionProfile = {
  id: string;
  name: string;
  properties?: Array<{ name: string; value: string }>;
};

type TexturePayload = {
  textures?: {
    SKIN?: {
      url?: string;
      metadata?: { model?: "slim" };
    };
  };
};

function decodeBase64(value: string): string {
  if (typeof Buffer !== "undefined") return Buffer.from(value, "base64").toString("utf8");
  return atob(value);
}

export async function GET(request: NextRequest) {
  if (process.env.NEXT_OUTPUT_MODE === "export") {
    return NextResponse.json({ found: false, username: "" });
  }
  const username = request.nextUrl.searchParams.get("username")?.trim();
  if (!username || !/^[A-Za-z0-9_]{3,16}$/.test(username)) {
    return NextResponse.json({ error: "Invalid username" }, { status: 400 });
  }

  const profileResponse = await fetch(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(username)}`, {
    headers: { "User-Agent": "PeraClientLauncher/1.0" },
    next: { revalidate: 3600 },
  });

  if (profileResponse.status === 404) {
    return NextResponse.json({ found: false, username });
  }

  if (!profileResponse.ok) {
    return NextResponse.json({ error: "Failed to check Minecraft profile" }, { status: profileResponse.status });
  }

  const profile = await profileResponse.json() as MojangProfile;
  const sessionResponse = await fetch(`https://sessionserver.mojang.com/session/minecraft/profile/${profile.id}`, {
    headers: { "User-Agent": "PeraClientLauncher/1.0" },
    next: { revalidate: 3600 },
  });

  if (!sessionResponse.ok) {
    return NextResponse.json({ found: true, username: profile.name, uuid: profile.id, skinUrl: null, model: "default" });
  }

  const session = await sessionResponse.json() as SessionProfile;
  const textures = session.properties?.find((property) => property.name === "textures");
  if (!textures?.value) {
    return NextResponse.json({ found: true, username: session.name, uuid: session.id, skinUrl: null, model: "default" });
  }

  const payload = JSON.parse(decodeBase64(textures.value)) as TexturePayload;
  const skin = payload.textures?.SKIN;
  return NextResponse.json({
    found: true,
    username: session.name,
    uuid: session.id,
    skinUrl: skin?.url ?? null,
    model: skin?.metadata?.model === "slim" ? "slim" : "default",
  });
}
