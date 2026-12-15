"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

export interface QRDisplayProps {
  shortUrl?: string;
  permanentUrl: string;
  title: string;
  /** Legacy fallback if only a single URL is provided */
  url?: string;
}

type LinkMode = "short" | "did";

export function QRDisplay({ shortUrl, permanentUrl, title, url }: QRDisplayProps) {
  const effectivePermanentUrl = permanentUrl || url || "";
  const [mode, setMode] = useState<LinkMode>(shortUrl ? "short" : "did");
  const [size, setSize] = useState(256);
  const [copied, setCopied] = useState(false);

  const activeUrl = mode === "short" && shortUrl ? shortUrl : effectivePermanentUrl;

  const qrSvgUrl = `/api/qr?url=${encodeURIComponent(activeUrl)}&size=${size}&format=svg`;
  const qrPngUrl = `/api/qr?url=${encodeURIComponent(activeUrl)}&size=${size}&format=png`;

  const handleDownload = (format: "svg" | "png") => {
    const link = document.createElement("a");
    link.href = format === "svg" ? qrSvgUrl : qrPngUrl;
    const slug = title.replace(/\s+/g, "-").toLowerCase();
    const suffix = mode === "short" ? "short" : "did";
    link.download = `${slug}-${suffix}-qr.${format}`;
    link.click();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for environments without clipboard API permissions
      const textarea = document.createElement("textarea");
      textarea.value = activeUrl;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      {/* Link format toggle */}
      {shortUrl && (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
          <div
            role="tablist"
            aria-label="Link format"
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "var(--space-2)",
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "short"}
              onClick={() => {
                setMode("short");
                setCopied(false);
              }}
              style={{
                padding: "var(--space-3)",
                border:
                  mode === "short"
                    ? "1px solid var(--color-accent)"
                    : "1px solid var(--color-bg-deep)",
                background:
                  mode === "short" ? "var(--color-bg-deep)" : "transparent",
                color:
                  mode === "short" ? "var(--color-text)" : "var(--color-text-muted)",
                fontFamily: "var(--font-mono)",
                fontSize: "var(--text-xs)",
                letterSpacing: "0.03em",
                cursor: "pointer",
                textAlign: "left",
                transition: "border-color var(--transition-fast)",
              }}
            >
              <div style={{ fontWeight: 500 }}>Compact short link</div>
              <div
                style={{
                  color: "var(--color-text-muted)",
                  marginTop: "var(--space-1)",
                }}
              >
                /c/&lt;code&gt;
              </div>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === "did"}
              onClick={() => {
                setMode("did");
                setCopied(false);
              }}
              style={{
                padding: "var(--space-3)",
                border:
                  mode === "did"
                    ? "1px solid var(--color-accent)"
                    : "1px solid var(--color-bg-deep)",
                background:
                  mode === "did" ? "var(--color-bg-deep)" : "transparent",
                color:
                  mode === "did" ? "var(--color-text)" : "var(--color-text-muted)",
                fontFamily: "var(--font-mono)",
                fontSize: "var(--text-xs)",
                letterSpacing: "0.03em",
                cursor: "pointer",
                textAlign: "left",
                transition: "border-color var(--transition-fast)",
              }}
            >
              <div style={{ fontWeight: 500 }}>Permanent DID link</div>
              <div
                style={{
                  color: "var(--color-text-muted)",
                  marginTop: "var(--space-1)",
                }}
              >
                /c/did:plc:.../slug
              </div>
            </button>
          </div>

          <p className="meta" style={{ margin: 0 }}>
            {mode === "short"
              ? "Fewer QR modules for small prints and compact NFC tags. Automatically follows handle changes."
              : "Direct link tied to the creator's immutable DID. Works without short-code redirection."}
          </p>
        </div>
      )}

      {/* QR preview */}
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          padding: "var(--space-6)",
          background: "#FFFFFF",
          border: "1px solid var(--color-bg-deep)",
        }}
      >
        <img
          src={qrSvgUrl}
          alt={`QR code for ${title}`}
          width={Math.min(size, 320)}
          height={Math.min(size, 320)}
          style={{
            display: "block",
            maxWidth: "100%",
            height: "auto",
          }}
        />
      </div>

      {/* Active URL + Copy */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "var(--space-2)",
          padding: "var(--space-3)",
          background: "var(--color-bg)",
          border: "1px solid var(--color-bg-deep)",
        }}
      >
        <code
          style={{
            flex: 1,
            fontFamily: "var(--font-mono)",
            fontSize: "var(--text-xs)",
            color: "var(--color-text)",
            wordBreak: "break-all",
          }}
        >
          {activeUrl}
        </code>
        <Button type="button" variant="secondary" onClick={handleCopy}>
          {copied ? "Copied" : "Copy URL"}
        </Button>
      </div>

      {/* Size & download controls */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "var(--space-3)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
          <label htmlFor="qr-size-select" className="meta">
            Download size
          </label>
          <select
            id="qr-size-select"
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
            style={{
              padding: "var(--space-2) var(--space-3)",
              border: "1px solid var(--color-bg-deep)",
              background: "var(--color-bg)",
              color: "var(--color-text)",
              fontFamily: "var(--font-mono)",
              fontSize: "var(--text-xs)",
            }}
          >
            <option value={128}>Small (128px)</option>
            <option value={256}>Medium (256px)</option>
            <option value={512}>Large (512px)</option>
            <option value={1024}>Print (1024px)</option>
          </select>
        </div>

        <div style={{ display: "flex", gap: "var(--space-2)" }}>
          <Button type="button" onClick={() => handleDownload("svg")} variant="secondary">
            Download SVG
          </Button>
          <Button type="button" onClick={() => handleDownload("png")} variant="secondary">
            Download PNG
          </Button>
        </div>
      </div>
    </div>
  );
}
