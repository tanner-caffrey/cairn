"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, TextArea } from "@/components/srcl";
import type { CairnDefinition } from "@cairn-garden/sdk";

type TrackingPreset = "none" | "anonymous" | "guestbook" | "full";

const TRACKING_PRESETS: { value: TrackingPreset; label: string; description: string }[] = [
  { value: "anonymous", label: "Anonymous", description: "Only count visits" },
  { value: "guestbook", label: "Guestbook", description: "Show names and messages" },
  { value: "full", label: "Full", description: "Track all interaction details" },
  { value: "none", label: "None", description: "No visitor tracking" },
];

interface SettingsFormProps {
  cairnUri: string;
  cairn: CairnDefinition;
  handle: string;
}

export function SettingsForm({ cairnUri, cairn, handle }: SettingsFormProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const [title, setTitle] = useState(cairn.title);
  const [description, setDescription] = useState(cairn.description || "");
  const [blessingEnabled, setBlessingEnabled] = useState(cairn.blessing?.enabled ?? false);
  const [blessingText, setBlessingText] = useState(cairn.blessing?.text || "");
  const [trackingPreset, setTrackingPreset] = useState<TrackingPreset>(
    cairn.visitorTracking?.enabled ? ((cairn.visitorTracking.preset as TrackingPreset) || "anonymous") : "none"
  );
  const [showVisitorCount, setShowVisitorCount] = useState(cairn.showVisitorCount ?? true);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      const res = await fetch("/api/cairns/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cairnUri,
          title,
          description: description || undefined,
          blessing: blessingEnabled
            ? {
                enabled: true,
                text: blessingText || cairn.blessing?.text,
                symbol: cairn.blessing?.symbol,
              }
            : { enabled: false },
          visitorTracking: {
            enabled: trackingPreset !== "none",
            preset: trackingPreset,
          },
          showVisitorCount,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to update cairn");
      }

      setSuccess(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="stack" style={{ gap: "var(--space-6)" }}>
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

      {success && (
        <div
          style={{
            padding: "var(--space-3)",
            border: "1px solid var(--color-success, #22c55e)",
            color: "var(--color-success, #22c55e)",
          }}
        >
          Settings saved successfully.
        </div>
      )}

      <section className="stack">
        <span className="text-xs text-muted uppercase">Basic Info</span>

        <Input
          label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          disabled={loading}
        />

        <div className="stack" style={{ gap: "var(--space-2)" }}>
          <label className="text-sm">URL Name</label>
          <div
            style={{
              padding: "var(--space-2) var(--space-3)",
              border: "1px solid var(--color-border)",
              background: "var(--color-bg-secondary)",
              fontFamily: "var(--font-family-mono)",
              fontSize: "var(--text-sm)",
              color: "var(--color-text-muted)",
            }}
          >
            cairn.garden/c/@{handle}/{cairn.name}
          </div>
          <p className="text-xs text-muted">URL name cannot be changed after creation.</p>
        </div>

        <TextArea
          label="Description (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          disabled={loading}
        />
      </section>

      <section className="stack">
        <span className="text-xs text-muted uppercase">Blessing</span>
        <label
          className="row"
          style={{
            gap: "var(--space-3)",
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            checked={blessingEnabled}
            onChange={(e) => setBlessingEnabled(e.target.checked)}
            disabled={loading}
          />
          <span className="text-sm">Grant blessings to visitors</span>
        </label>

        {blessingEnabled && (
          <Input
            label="Blessing text"
            value={blessingText}
            onChange={(e) => setBlessingText(e.target.value)}
            placeholder="May peace guide you"
            disabled={loading}
          />
        )}
      </section>

      <section className="stack">
        <span className="text-xs text-muted uppercase">Visitor Tracking</span>
        <div className="stack" style={{ gap: "var(--space-2)" }}>
          {TRACKING_PRESETS.map((preset) => (
            <label
              key={preset.value}
              className="row"
              style={{
                gap: "var(--space-3)",
                padding: "var(--space-3)",
                border: `1px solid ${trackingPreset === preset.value ? "var(--color-fg)" : "var(--color-border)"}`,
                background: trackingPreset === preset.value ? "var(--color-bg-secondary)" : "transparent",
                cursor: "pointer",
              }}
            >
              <input
                type="radio"
                name="tracking"
                value={preset.value}
                checked={trackingPreset === preset.value}
                onChange={(e) => setTrackingPreset(e.target.value as TrackingPreset)}
                disabled={loading}
              />
              <div>
                <div className="text-sm">{preset.label}</div>
                <div className="text-xs text-muted">{preset.description}</div>
              </div>
            </label>
          ))}
        </div>

        <label
          className="row"
          style={{
            gap: "var(--space-3)",
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            checked={showVisitorCount}
            onChange={(e) => setShowVisitorCount(e.target.checked)}
            disabled={loading}
          />
          <span className="text-sm">Show visitor count publicly</span>
        </label>

        {trackingPreset !== "none" && (
          <div
            style={{
              padding: "var(--space-3)",
              border: "1px solid var(--color-border)",
              background: "var(--color-bg-secondary)",
              marginTop: "var(--space-2)",
            }}
          >
            <p className="text-xs text-muted" style={{ margin: 0 }}>
              Visitor tracking uses your session to write visitor records to your ATProto repo.
            </p>
          </div>
        )}
      </section>

      <div className="row" style={{ gap: "var(--space-3)" }}>
        <Button type="submit" isDisabled={loading || !title}>
          {loading ? "Saving..." : "Save Changes"}
        </Button>
        <Button
          theme="SECONDARY"
          onClick={() => router.push(`/c/${handle}/${cairn.name}`)}
          isDisabled={loading}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
