import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  getActiveMasterDataCached,
  getMasterDataCached,
} from "@/lib/master-data";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Tidak terautentikasi." },
      { status: 401 }
    );
  }

  const activeOnly = request.nextUrl.searchParams.get("activeOnly") === "1";
  const data = activeOnly
    ? await getActiveMasterDataCached()
    : await getMasterDataCached();

  return NextResponse.json(data, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
