import { NextResponse } from "next/server";
import { LAUNCHER_ADMIN_URL } from "@/lib/admin-config";

export const dynamic = "force-static";

export async function GET() {
  try {
    const response = await fetch(`${LAUNCHER_ADMIN_URL}/api/modpacks`, { next: { revalidate: 60 } });
    const data = await response.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ success: false, modpacks: [] });
  }
}
