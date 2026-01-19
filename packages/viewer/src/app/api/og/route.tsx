import { ImageResponse } from "@vercel/og";
import { NextRequest } from "next/server";

export const runtime = "edge";

const SYMBOLS: Record<string, string> = {
  prayer: "🙏",
  memorial: "🕯️",
  offering: "🌿",
  witness: "👁️",
};

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const title = searchParams.get("title") || "Cairn";
  const type = searchParams.get("type") || "witness";
  const creator = searchParams.get("creator") || "";

  const symbol = SYMBOLS[type] || "🪨";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#000",
          color: "#fff",
          fontFamily: "monospace",
        }}
      >
        <div style={{ fontSize: 120 }}>{symbol}</div>
        <div
          style={{
            fontSize: 48,
            marginTop: 20,
            maxWidth: "80%",
            textAlign: "center",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {title}
        </div>
        {creator && (
          <div style={{ fontSize: 24, marginTop: 10, opacity: 0.7 }}>
            by @{creator}
          </div>
        )}
        <div style={{ fontSize: 18, marginTop: 40, opacity: 0.5 }}>
          cairn.garden
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  );
}
