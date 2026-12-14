import { NextRequest, NextResponse } from "next/server";
import { fetchImageBlob } from "@/lib/blob";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ did: string; cid: string }> }
) {
  const { did, cid } = await params;

  const image = await fetchImageBlob(did, cid);
  if (!image) {
    return NextResponse.json({ error: "Blob not found" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(image.bytes), {
    status: 200,
    headers: {
      "Content-Type": image.type,
      // The file is someone else's upload: a browser must never treat it as a page.
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
