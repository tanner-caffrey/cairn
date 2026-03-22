"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

interface QRDisplayProps {
  url: string;
  title: string;
}

export function QRDisplay({ url, title }: QRDisplayProps) {
  const [size, setSize] = useState(256);

  const qrSvgUrl = `/api/qr?url=${encodeURIComponent(url)}&size=${size}&format=svg`;
  const qrPngUrl = `/api/qr?url=${encodeURIComponent(url)}&size=${size}&format=png`;

  const handleDownload = (format: "svg" | "png") => {
    const link = document.createElement("a");
    link.href = format === "svg" ? qrSvgUrl : qrPngUrl;
    link.download = `${title.replace(/\s+/g, "-").toLowerCase()}-qr.${format}`;
    link.click();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          padding: "var(--space-4)",
          background: "#fff",
        }}
      >
        <img
          src={qrSvgUrl}
          alt={`QR code for ${title}`}
          width={size}
          height={size}
        />
      </div>

      <div style={{ display: "flex", gap: "var(--space-3)", justifyContent: "center" }}>
        <label className="meta">Size:</label>
        <select
          value={size}
          onChange={(e) => setSize(Number(e.target.value))}
          style={{
            padding: "var(--space-2)",
            border: "1px solid var(--color-border)",
            background: "var(--color-bg)",
            fontSize: "var(--text-sm)",
          }}
        >
          <option value={128}>Small</option>
          <option value={256}>Medium</option>
          <option value={512}>Large</option>
          <option value={1024}>Print</option>
        </select>
      </div>

      <div style={{ display: "flex", gap: "var(--space-3)", justifyContent: "center" }}>
        <Button onClick={() => handleDownload("svg")} variant="secondary">
          Download SVG
        </Button>
        <Button onClick={() => handleDownload("png")} variant="secondary">
          Download PNG
        </Button>
      </div>

      <p
        className="meta"
        style={{
          textAlign: "center",
          fontFamily: "var(--font-family-mono)",
          wordBreak: "break-all",
        }}
      >
        {url}
      </p>
    </div>
  );
}
