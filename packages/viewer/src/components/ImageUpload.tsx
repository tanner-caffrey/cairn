"use client";

import { useState, useRef, useId } from "react";
import type { BlobRef } from "@cairn-garden/sdk";

interface ImageUploadProps {
  onUpload: (blob: BlobRef) => void;
  onRemove: () => void;
  currentBlob?: BlobRef | null;
  disabled?: boolean;
}

const MAX_SIZE = 2 * 1024 * 1024; // 2MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];

export function ImageUpload({ onUpload, onRemove, currentBlob, disabled }: ImageUploadProps) {
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  const handleSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError("Invalid file type. Allowed: JPEG, PNG, GIF, WebP");
      return;
    }

    if (file.size > MAX_SIZE) {
      setError("File too large. Maximum size is 2MB");
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      setPreview(ev.target?.result as string);
    };
    reader.readAsDataURL(file);

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Upload failed");
      }

      onUpload(data.blob);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
      setPreview(null);
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = () => {
    setPreview(null);
    setError(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
    onRemove();
  };

  const hasImage = preview || currentBlob;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
      <input
        ref={inputRef}
        type="file"
        accept={ALLOWED_TYPES.join(",")}
        onChange={handleSelect}
        disabled={disabled || uploading}
        style={{ display: "none" }}
        id={inputId}
      />

      {hasImage ? (
        <div
          style={{
            position: "relative",
            border: "1px solid var(--cairn-accent, var(--color-bg-deep))",
            background: "var(--cairn-bg, var(--color-bg))",
            padding: "var(--space-2)",
          }}
        >
          {preview && (
            <img
              src={preview}
              alt="Preview"
              style={{
                maxWidth: "100%",
                maxHeight: "200px",
                display: "block",
              }}
            />
          )}
          {!preview && currentBlob && (
            <div
              style={{
                padding: "var(--space-4)",
                textAlign: "center",
                fontFamily: "var(--font-mono)",
                fontSize: "var(--text-xs)",
                color: "var(--cairn-accent, var(--color-text-muted))",
              }}
            >
              Image uploaded
            </div>
          )}
          <button
            type="button"
            onClick={handleRemove}
            disabled={disabled || uploading}
            style={{
              position: "absolute",
              top: "var(--space-2)",
              right: "var(--space-2)",
              padding: "var(--space-1) var(--space-2)",
              border: "1px solid var(--cairn-accent, var(--color-bg-deep))",
              background: "var(--cairn-bg, var(--color-bg))",
              color: "var(--cairn-text, var(--color-text))",
              fontFamily: "var(--font-mono)",
              cursor: disabled || uploading ? "not-allowed" : "pointer",
              fontSize: "var(--text-xs)",
            }}
          >
            Remove
          </button>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "var(--space-2)",
            padding: "var(--space-6)",
            border: "1px dashed var(--cairn-accent, var(--color-text-subtle))",
            cursor: disabled || uploading ? "not-allowed" : "pointer",
            opacity: disabled || uploading ? 0.5 : 1,
            transition: "border-color var(--transition-fast)",
          }}
        >
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "var(--text-sm)",
              color: "var(--cairn-text, var(--color-text))",
            }}
          >
            {uploading ? "Uploading..." : "Click to add an image"}
          </span>
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "var(--text-xs)",
              color: "var(--cairn-accent, var(--color-text-muted))",
            }}
          >
            JPEG, PNG, GIF, or WebP (max 2MB)
          </span>
        </label>
      )}

      {error && (
        <div
          style={{
            padding: "var(--space-2) var(--space-3)",
            border: "1px solid var(--color-error)",
            color: "var(--color-error)",
            fontSize: "var(--text-sm)",
          }}
        >
          {error}
        </div>
      )}
    </div>
  );
}
