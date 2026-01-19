import { NextRequest, NextResponse } from "next/server";

async function resolvePdsEndpoint(did: string): Promise<string | null> {
  try {
    if (did.startsWith("did:plc:")) {
      const res = await fetch(`https://plc.directory/${did}`, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return null;
      const doc = await res.json();
      const pdsService = doc.service?.find(
        (s: { id: string; type: string; serviceEndpoint: string }) =>
          s.type === "AtprotoPersonalDataServer"
      );
      return pdsService?.serviceEndpoint || null;
    }
    if (did.startsWith("did:web:")) {
      const host = did.slice(8).replace(/%3A/g, ":");
      const res = await fetch(`https://${host}/.well-known/did.json`, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return null;
      const doc = await res.json();
      const pdsService = doc.service?.find(
        (s: { id: string; type: string; serviceEndpoint: string }) =>
          s.type === "AtprotoPersonalDataServer"
      );
      return pdsService?.serviceEndpoint || null;
    }
    return null;
  } catch {
    return null;
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ did: string; cid: string }> }
) {
  const { did, cid } = await params;

  const pdsEndpoint = await resolvePdsEndpoint(did);
  if (!pdsEndpoint) {
    return NextResponse.json({ error: "Could not resolve PDS" }, { status: 404 });
  }

  try {
    const blobUrl = `${pdsEndpoint}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${encodeURIComponent(cid)}`;
    const blobRes = await fetch(blobUrl);

    if (!blobRes.ok) {
      return NextResponse.json({ error: "Blob not found" }, { status: 404 });
    }

    const contentType = blobRes.headers.get("content-type") || "application/octet-stream";
    const blob = await blobRes.arrayBuffer();

    return new NextResponse(blob, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to fetch blob" }, { status: 500 });
  }
}
