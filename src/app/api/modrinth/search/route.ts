import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-static";

const TYPE_MAP: Record<string, string> = {
  mods: "mod",
  modpacks: "modpack",
  resourcepacks: "resourcepack",
  shaders: "shader",
  datapacks: "datapack",
  servers: "server",
};

export async function GET(request: NextRequest) {
  if (process.env.NEXT_OUTPUT_MODE === "export") {
    return NextResponse.json({ hits: [], offset: 0, limit: 20, total_hits: 0 });
  }
  const searchParams = request.nextUrl.searchParams;
  const section = searchParams.get("type") ?? "mods";
  const projectType = TYPE_MAP[section] ?? "mod";
  const query = searchParams.get("query") ?? "";
  const index = searchParams.get("index") ?? "downloads";
  const version = searchParams.get("version");
  const limit = searchParams.get("limit") ?? "20";
  const offset = searchParams.get("offset") ?? "0";
  const allowFallback = searchParams.get("fallback") === "1";

  const requestModrinth = (withVersion: boolean) => {
    const facets = [[`project_type:${projectType}`]];
    if (version && withVersion) facets.push([`versions:${version}`]);
    const url = new URL("https://api.modrinth.com/v2/search");
    url.searchParams.set("query", query);
    url.searchParams.set("facets", JSON.stringify(facets));
    url.searchParams.set("index", index);
    url.searchParams.set("limit", limit);
    url.searchParams.set("offset", offset);
    return fetch(url, {
      headers: {
        "User-Agent": "PeraClientLauncher/1.0 (contact: local-preview)",
      },
      next: { revalidate: 300 },
    });
  };

  const response = await requestModrinth(true);

  if (!response.ok) {
    return NextResponse.json({ error: "Failed to fetch Modrinth projects" }, { status: response.status });
  }

  const data = await response.json();
  if (!allowFallback || !version || (data.hits?.length ?? 0) > 0) {
    return NextResponse.json(data);
  }

  const fallbackResponse = await requestModrinth(false);
  if (!fallbackResponse.ok) {
    return NextResponse.json(data);
  }

  const fallbackData = await fallbackResponse.json();
  return NextResponse.json({ ...fallbackData, fallback: true, requestedVersion: version });
}
