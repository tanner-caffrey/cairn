import { NextResponse } from "next/server";
import { getOAuthClient } from "@/lib/oauth";

export const dynamic = "force-dynamic";

export async function GET() {
  const jwks = await getOAuthClient().getJwks();

  return NextResponse.json(jwks, {
    headers: {
      "Cache-Control": "public, max-age=3600",
    },
  });
}
