"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, TextArea } from "@/components/srcl";
import { ImageUpload } from "@/components/ImageUpload";
import type { BlobRef } from "@cairn-garden/sdk";

const CAIRN_TYPES = [
  { value: "prayer", label: "Prayer", description: "A place for spiritual intentions", symbol: "🙏" },
  { value: "memorial", label: "Memorial", description: "A place to honor and remember", symbol: "🕯️" },
  { value: "offering", label: "Offering", description: "A place to leave symbolic gifts", symbol: "🌿" },
  { value: "witness", label: "Witness", description: "A place to acknowledge truth", symbol: "👁️" },
];

const TRACKING_PRESETS = [
  { value: "anonymous", label: "Anonymous", description: "Only count visits" },
  { value: "guestbook", label: "Guestbook", description: "Show names and messages" },
  { value: "full", label: "Full", description: "Track all interaction details" },
  { value: "none", label: "None", description: "No visitor tracking" },
];

export function CreateCairnForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [type, setType] = useState("prayer");
  const [description, setDescription] = useState("");
  const [blessingEnabled, setBlessingEnabled] = useState(true);
  const [blessingText, setBlessingText] = useState("");
  const [trackingPreset, setTrackingPreset] = useState("anonymous");
  const [showVisitorCount, setShowVisitorCount] = useState(true);
  const [imagery, setImagery] = useState<BlobRef | null>(null);
  const [imageAlt, setImageAlt] = useState("");

  const selectedType = CAIRN_TYPES.find((t) => t.value === type);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/cairns/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
          title,
          type,
          description: description || undefined,
          imagery: imagery || undefined,
          imageAlt: imageAlt || undefined,
          blessing: blessingEnabled
            ? {
                enabled: true,
                text: blessingText || `May ${selectedType?.label.toLowerCase()} guide you`,
                symbol: selectedType?.symbol,
              }
            : undefined,
          visitorTracking: {
            enabled: trackingPreset !== "none",
            preset: trackingPreset,
          },
          showVisitorCount,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to create cairn");
      }

      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="stack" style={{ gap: "var(--space-8)" }}>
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

      <section className="stack">
        <span className="text-xs text-muted uppercase">Basic Info</span>

        <Input
          label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Forest Shrine"
          required
          disabled={loading}
        />

        <div className="stack" style={{ gap: "var(--space-2)" }}>
          <label className="text-sm">URL Name</label>
          <div className="row" style={{ gap: "var(--space-2)" }}>
            <span className="text-muted text-sm">cairn.garden/c/@you/</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
              placeholder="forest-shrine"
              required
              disabled={loading}
              pattern="[a-z0-9-]+"
              style={{
                flex: 1,
                padding: "var(--space-2) var(--space-3)",
                border: "1px solid var(--color-border)",
                background: "var(--color-bg)",
                fontFamily: "var(--font-family-mono)",
                fontSize: "var(--text-sm)",
              }}
            />
          </div>
        </div>

        <TextArea
          label="Description (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="A quiet place in the digital woods..."
          rows={3}
          disabled={loading}
        />

        <div className="stack" style={{ gap: "var(--space-2)" }}>
          <label className="text-sm">Image (optional)</label>
          <ImageUpload
            onUpload={setImagery}
            onRemove={() => setImagery(null)}
            currentBlob={imagery}
            disabled={loading}
          />
          {imagery && (
            <Input
              label="Image description (for accessibility)"
              value={imageAlt}
              onChange={(e) => setImageAlt(e.target.value)}
              placeholder="A forest clearing with sunlight..."
              disabled={loading}
            />
          )}
        </div>
      </section>

      <section className="stack">
        <span className="text-xs text-muted uppercase">Type</span>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "var(--space-3)",
          }}
        >
          {CAIRN_TYPES.map((t) => (
            <label
              key={t.value}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "var(--space-3)",
                padding: "var(--space-3)",
                border: `1px solid ${type === t.value ? "var(--color-fg)" : "var(--color-border)"}`,
                background: type === t.value ? "var(--color-bg-secondary)" : "transparent",
                cursor: "pointer",
              }}
            >
              <input
                type="radio"
                name="type"
                value={t.value}
                checked={type === t.value}
                onChange={(e) => setType(e.target.value)}
                style={{ display: "none" }}
                disabled={loading}
              />
              <span className="text-xl">{t.symbol}</span>
              <div>
                <div>{t.label}</div>
                <div className="text-xs text-muted">{t.description}</div>
              </div>
            </label>
          ))}
        </div>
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
            placeholder={`May ${selectedType?.label.toLowerCase()} guide you`}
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
                onChange={(e) => setTrackingPreset(e.target.value)}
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
              Enabling visitor tracking allows cairn.garden to record visitors on your behalf.
              Your session will be used to write visitor records to your ATProto repo.
              You can change these settings anytime from your cairn&apos;s settings page.
            </p>
          </div>
        )}
      </section>

      <Button type="submit" isDisabled={loading || !name || !title}>
        {loading ? "Creating..." : "Create Cairn"}
      </Button>
    </form>
  );
}
