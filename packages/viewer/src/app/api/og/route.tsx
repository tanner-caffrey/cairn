import { ImageResponse } from "@vercel/og";
import { NextRequest } from "next/server";

export const runtime = "edge";

interface OgThemePalette {
  bg: string;
  text: string;
  accent: string;
  font: "sans" | "serif" | "mono";
}

const OG_PRESETS: Record<string, OgThemePalette> = {
  "trail-dark": {
    bg: "#1E2A21",
    text: "#E8DCC8",
    accent: "#A08060",
    font: "serif",
  },
  hearth: {
    bg: "#2C231E",
    text: "#E8DCC8",
    accent: "#A08060",
    font: "serif",
  },
  "quiet-light": {
    bg: "#FAFAF7",
    text: "#2A2A26",
    accent: "#8A8478",
    font: "sans",
  },
  twilight: {
    bg: "#1A1A2E",
    text: "#B8B8D8",
    accent: "#6B6BB0",
    font: "serif",
  },
  forest: {
    bg: "#0A2A1A",
    text: "#A8D8B8",
    accent: "#4A8A6A",
    font: "serif",
  },
};

const HEX_COLOR_RE = /^#?[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/;

function sanitizeHexColor(value: string | null, fallback: string): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return fallback;
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}

function getFontStack(font: string | null, fallback: OgThemePalette["font"]): string {
  const chosen = font === "sans" || font === "serif" || font === "mono" ? font : fallback;
  if (chosen === "mono") {
    return "ui-monospace, SFMono-Regular, Menlo, monospace";
  }
  if (chosen === "sans") {
    return "-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
  }
  return "Georgia, Times New Roman, serif";
}

/**
 * Per-cairn themed Open Graph card with topographic contour motif.
 *
 * Supported query params:
 * - title: Cairn title (default: "Cairn")
 * - creator: Creator handle (optional, leading "@" stripped)
 * - description: Short excerpt shown below title (optional, truncated to 140 chars)
 * - preset (or theme): "trail-dark" | "hearth" | "quiet-light" | "twilight" | "forest"
 * - bg: Custom hex background color (overrides preset)
 * - text: Custom hex text color (overrides preset)
 * - accent: Custom hex accent color (overrides preset)
 * - font: "sans" | "serif" | "mono" (overrides preset)
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;

  const rawTitle = (searchParams.get("title") || "Cairn").trim();
  const title = rawTitle.length > 80 ? `${rawTitle.slice(0, 77)}...` : rawTitle;

  const rawCreator = (searchParams.get("creator") || "").trim().replace(/^@/, "");
  const rawDescription = (searchParams.get("description") || "").trim();
  const description =
    rawDescription.length > 140
      ? `${rawDescription.slice(0, 137)}...`
      : rawDescription;

  const presetKey = (
    searchParams.get("preset") ||
    searchParams.get("theme") ||
    "trail-dark"
  ).toLowerCase();
  const base = OG_PRESETS[presetKey] || OG_PRESETS["trail-dark"];

  const bg = sanitizeHexColor(searchParams.get("bg"), base.bg);
  const text = sanitizeHexColor(searchParams.get("text"), base.text);
  const accent = sanitizeHexColor(searchParams.get("accent"), base.accent);
  const fontFamily = getFontStack(searchParams.get("font"), base.font);

  const titleSize = title.length > 44 ? 52 : title.length > 26 ? 62 : 72;

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          position: "relative",
          backgroundColor: bg,
          color: text,
          padding: "56px 72px",
          fontFamily,
          overflow: "hidden",
        }}
      >
        {/* Topographic contour backdrop */}
        <svg
          width="1200"
          height="630"
          viewBox="0 0 1200 630"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "1200px",
            height: "630px",
          }}
        >
          <g fill="none" stroke={accent} strokeWidth="1.5" opacity="0.22">
            {/* Upper-right ridge contours */}
            <ellipse cx="980" cy="140" rx="460" ry="280" transform="rotate(-14 980 140)" />
            <ellipse cx="980" cy="140" rx="390" ry="230" transform="rotate(-14 980 140)" />
            <ellipse cx="980" cy="140" rx="320" ry="185" transform="rotate(-14 980 140)" />
            <ellipse cx="980" cy="140" rx="250" ry="140" transform="rotate(-14 980 140)" />
            <ellipse cx="980" cy="140" rx="180" ry="98" transform="rotate(-14 980 140)" />
            <ellipse cx="980" cy="140" rx="110" ry="58" transform="rotate(-14 980 140)" />

            {/* Lower-left hill contours */}
            <ellipse cx="180" cy="560" rx="420" ry="250" transform="rotate(18 180 560)" />
            <ellipse cx="180" cy="560" rx="340" ry="198" transform="rotate(18 180 560)" />
            <ellipse cx="180" cy="560" rx="260" ry="148" transform="rotate(18 180 560)" />
            <ellipse cx="180" cy="560" rx="180" ry="100" transform="rotate(18 180 560)" />
            <ellipse cx="180" cy="560" rx="100" ry="54" transform="rotate(18 180 560)" />

            {/* Subtle mid-field contour */}
            <ellipse cx="640" cy="340" rx="540" ry="310" opacity="0.55" />
          </g>
        </svg>

        {/* Subtle inner border frame */}
        <div
          style={{
            position: "absolute",
            top: "24px",
            left: "24px",
            right: "24px",
            bottom: "24px",
            border: `1px solid ${accent}`,
            opacity: 0.28,
            display: "flex",
          }}
        />

        {/* Top header bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            position: "relative",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            {/* Minimal stacked-stone cairn emblem */}
            <svg width="32" height="32" viewBox="0 0 32 32">
              <ellipse cx="16" cy="24" rx="11" ry="4" fill={accent} opacity="0.9" />
              <ellipse cx="16" cy="16.5" rx="8" ry="3.2" fill={accent} opacity="0.8" />
              <ellipse cx="16" cy="10" rx="4.5" ry="2.4" fill={accent} />
            </svg>
            <span
              style={{
                fontSize: "20px",
                letterSpacing: "0.18em",
                textTransform: "uppercase",
                color: accent,
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              }}
            >
              CAIRN
            </span>
          </div>

          <div
            style={{
              width: "120px",
              height: "1px",
              backgroundColor: accent,
              opacity: 0.45,
              display: "flex",
            }}
          />
        </div>

        {/* Main title & optional description */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "22px",
            position: "relative",
            maxWidth: "980px",
          }}
        >
          <div
            style={{
              fontSize: `${titleSize}px`,
              lineHeight: 1.15,
              fontWeight: 400,
              letterSpacing: "-0.01em",
              color: text,
              display: "flex",
            }}
          >
            {title}
          </div>

          {description && (
            <div
              style={{
                fontSize: "26px",
                lineHeight: 1.45,
                color: text,
                opacity: 0.78,
                fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
                display: "flex",
              }}
            >
              {description}
            </div>
          )}
        </div>

        {/* Footer attribution */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            position: "relative",
            borderTop: `1px solid ${accent}`,
            paddingTop: "20px",
            opacity: 0.85,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: "22px",
          }}
        >
          <div style={{ display: "flex", color: accent }}>
            {rawCreator ? `by @${rawCreator}` : "Digital shrine on ATProto"}
          </div>
          <div style={{ display: "flex", color: text, opacity: 0.7 }}>
            cairn.garden
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  );
}
