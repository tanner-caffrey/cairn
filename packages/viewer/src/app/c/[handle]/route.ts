import { NextRequest, NextResponse } from "next/server";
import { lookupShortCode } from "@/lib/short-codes";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ handle: string }> }
) {
  const { handle } = await params;

  // Short codes are 8 characters - if longer, it's probably a handle
  if (handle.length !== 8) {
    return NextResponse.json({ error: "Invalid short code" }, { status: 404 });
  }

  const data = await lookupShortCode(handle);

  if (!data) {
    return NextResponse.json({ error: "Short code not found" }, { status: 404 });
  }

  // Redirect to the canonical URL
  const redirectUrl = `/c/${encodeURIComponent(data.creatorHandle)}/${encodeURIComponent(data.cairnName)}`;

  return NextResponse.redirect(new URL(redirectUrl, request.url), 302);
}
