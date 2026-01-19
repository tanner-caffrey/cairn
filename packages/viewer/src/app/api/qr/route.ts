import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const url = searchParams.get("url");
  const size = parseInt(searchParams.get("size") || "256", 10);
  const format = searchParams.get("format") || "svg";

  if (!url) {
    return NextResponse.json({ error: "URL required" }, { status: 400 });
  }

  if (!url.startsWith("https://cairn.garden/")) {
    return NextResponse.json({ error: "Invalid cairn URL" }, { status: 400 });
  }

  try {
    if (format === "svg") {
      const svg = await QRCode.toString(url, {
        type: "svg",
        width: size,
        margin: 2,
        color: {
          dark: "#000000",
          light: "#ffffff",
        },
      });
      return new NextResponse(svg, {
        headers: {
          "Content-Type": "image/svg+xml",
          "Cache-Control": "public, max-age=31536000",
        },
      });
    } else {
      const buffer = await QRCode.toBuffer(url, {
        type: "png",
        width: size,
        margin: 2,
      });
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "public, max-age=31536000",
        },
      });
    }
  } catch (error) {
    console.error("QR generation error:", error);
    return NextResponse.json({ error: "QR generation failed" }, { status: 500 });
  }
}
