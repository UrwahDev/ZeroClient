import { NextResponse } from "next/server";
import { LAUNCHER_ADMIN_URL } from "@/lib/admin-config";

export const dynamic = "force-static";

export async function GET(request: Request) {
  if (process.env.NEXT_OUTPUT_MODE === "export") {
    return NextResponse.json({ updateAvailable: false, maintenance: false });
  }
  try {
    const { searchParams } = new URL(request.url);
    const upstream = `${LAUNCHER_ADMIN_URL}/api/launcher-config?${searchParams.toString()}`;
    const response = await fetch(upstream, { next: { revalidate: 60 } });
    const data = await response.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ updateAvailable: false, maintenance: false });
  }
}
