import { NextResponse } from "next/server";
import { getOAuthClientMetadata } from "@/lib/oauth";

export const dynamic = "force-dynamic";

export async function GET() {
  const metadata = getOAuthClientMetadata();

  return NextResponse.json(metadata, {
    headers: {
      "Cache-Control": "public, max-age=300",
    },
  });
}
