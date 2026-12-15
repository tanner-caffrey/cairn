import { NextRequest, NextResponse } from "next/server";
import { lookupShortCode } from "@/lib/short-codes";
import { resolveDidToHandle } from "@/lib/pds";
import { isMockMode, resolveMockDidToHandle } from "@/lib/mock-data";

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

  // Resolve creator DID dynamically so printed QR/NFC short links survive handle changes.
  // Falls back to the permanent DID if handle resolution is unavailable.
  const mockHandle = isMockMode() ? resolveMockDidToHandle(data.creatorDid) : null;
  let targetAuthority: string;
  if (mockHandle) {
    targetAuthority = mockHandle;
  } else {
    const resolvedHandle = await resolveDidToHandle(data.creatorDid);
    targetAuthority = resolvedHandle || data.creatorDid;
  }

  const redirectUrl = `/c/${encodeURIComponent(targetAuthority)}/${encodeURIComponent(data.cairnName)}`;

  return NextResponse.redirect(new URL(redirectUrl, request.url), 302);
}
