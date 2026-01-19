"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { BlessingConfig, VisitorTrackingConfig } from "@cairn-garden/sdk";
import { Button, TextArea } from "@/components/srcl";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";

interface Props {
  cairnUri: string;
  cairnType: string;
  blessing?: BlessingConfig;
  visitorTracking?: VisitorTrackingConfig;
}

function getTrackingDisclosure(config?: VisitorTrackingConfig): string | null {
  if (!config?.enabled) return null;

  const preset = config.preset || "none";
  switch (preset) {
    case "none":
      return null;
    case "anonymous":
      return "This cairn records anonymous visit timestamps.";
    case "guestbook":
      return "This cairn records your handle and a preview of your message.";
    case "full":
      return "This cairn records your handle and full interaction details.";
    default:
      return "This cairn may record information about your visit.";
  }
}

export function InteractionForm({ cairnUri, cairnType, blessing, visitorTracking }: Props) {
  const [content, setContent] = useState("");
  const [acceptBlessing, setAcceptBlessing] = useState(true);
  const trackingDisclosure = getTrackingDisclosure(visitorTracking);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const isOnline = useOnlineStatus();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/cairns/interact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cairnUri,
          content: content ? { text: content } : undefined,
          acceptBlessing,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Interaction failed");
      }

      setSuccess(true);
      setContent("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div
        className="stack text-center"
        style={{
          padding: "var(--space-6)",
          border: "1px solid var(--color-border)",
        }}
      >
        <span className="text-3xl">{blessing?.symbol || "✨"}</span>
        <div>
          <p>Your mark has been left</p>
          {blessing?.enabled && acceptBlessing && (
            <p className="text-sm text-muted" style={{ marginTop: "var(--space-2)" }}>
              You carry the blessing: {blessing.text}
            </p>
          )}
        </div>
        <button
          onClick={() => setSuccess(false)}
          className="text-sm text-muted"
          style={{ background: "none", border: "none", cursor: "pointer", textDecoration: "underline" }}
        >
          Leave another mark
        </button>
      </div>
    );
  }

  const getPlaceholder = () => {
    switch (cairnType) {
      case "prayer":
        return "Your intention (optional)...";
      case "memorial":
        return "Share a memory or message...";
      case "offering":
        return "What do you offer?";
      case "witness":
        return "I witness...";
      default:
        return "Leave a message (optional)...";
    }
  };

  if (!isOnline) {
    return (
      <div
        style={{
          padding: "var(--space-4)",
          border: "1px solid var(--color-border)",
          background: "var(--color-bg-secondary)",
          textAlign: "center",
        }}
      >
        <p className="text-muted" style={{ margin: 0 }}>
          You&apos;re offline. Connect to leave your mark.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="stack">
      {error && (
        <div
          style={{
            padding: "var(--space-3)",
            border: "1px solid var(--color-error)",
            color: "var(--color-error)",
          }}
        >
          {error}
        </div>
      )}

      <TextArea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder={getPlaceholder()}
        rows={4}
        disabled={loading}
      />

      {blessing?.enabled && (
        <label
          className="row"
          style={{
            padding: "var(--space-3)",
            border: "1px solid var(--color-border)",
            cursor: "pointer",
            gap: "var(--space-3)",
          }}
        >
          <input
            type="checkbox"
            checked={acceptBlessing}
            onChange={(e) => setAcceptBlessing(e.target.checked)}
            disabled={loading}
          />
          <span className="text-sm">
            Accept blessing: {blessing.symbol} {blessing.text}
          </span>
        </label>
      )}

      {trackingDisclosure && (
        <div
          style={{
            padding: "var(--space-3)",
            border: "1px solid var(--color-border)",
            background: "var(--color-bg-secondary)",
          }}
        >
          <p className="text-xs text-muted" style={{ margin: 0 }}>
            {trackingDisclosure}
          </p>
        </div>
      )}

      <Button type="submit" isDisabled={loading}>
        {loading ? "Leaving mark..." : "Leave your mark"}
      </Button>

      <p className="text-xs text-muted text-center">
        Sign in to leave your mark on this cairn
      </p>
    </form>
  );
}
