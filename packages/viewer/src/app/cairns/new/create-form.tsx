"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, TextArea } from "@/components/srcl";
import { ImageUpload } from "@/components/ImageUpload";
import { PRESET_THEMES, PRESET_METADATA, FONT_STACKS } from "@/lib/themes";
import type { BlobRef, ThemeConfig } from "@cairn-garden/sdk";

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
  const [themePreset, setThemePreset] = useState<ThemeConfig["preset"]>("default");
  const [customizeTheme, setCustomizeTheme] = useState(false);
  const [customColors, setCustomColors] = useState({
    backgroundColor: "",
    textColor: "",
    accentColor: "",
    fontFamily: "" as ThemeConfig["fontFamily"] | "",
  });

  const selectedType = CAIRN_TYPES.find((t) => t.value === type);
  const presetTheme = themePreset ? PRESET_THEMES[themePreset] : PRESET_THEMES.default;

  // Compute effective theme for live preview
  const effectiveTheme = {
    backgroundColor: customizeTheme && customColors.backgroundColor
      ? customColors.backgroundColor
      : presetTheme.backgroundColor,
    textColor: customizeTheme && customColors.textColor
      ? customColors.textColor
      : presetTheme.textColor,
    accentColor: customizeTheme && customColors.accentColor
      ? customColors.accentColor
      : presetTheme.accentColor,
    fontFamily: customizeTheme && customColors.fontFamily
      ? customColors.fontFamily
      : presetTheme.fontFamily,
  };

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
          theme: customizeTheme
            ? {
                preset: themePreset,
                backgroundColor: customColors.backgroundColor || undefined,
                textColor: customColors.textColor || undefined,
                accentColor: customColors.accentColor || undefined,
                fontFamily: customColors.fontFamily || undefined,
              }
            : { preset: themePreset },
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
    <form
      onSubmit={handleSubmit}
      className="stack cairn-themed"
      style={{
        gap: "var(--space-8)",
        "--cairn-bg": effectiveTheme.backgroundColor,
        "--cairn-text": effectiveTheme.textColor,
        "--cairn-accent": effectiveTheme.accentColor,
        "--cairn-font": FONT_STACKS[effectiveTheme.fontFamily as keyof typeof FONT_STACKS],
        backgroundColor: "var(--cairn-bg)",
        color: "var(--cairn-text)",
        padding: "var(--space-6)",
        transition: "background-color 0.2s, color 0.2s",
      } as React.CSSProperties}
    >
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
                border: "1px solid var(--cairn-accent, var(--color-border))",
                background: "transparent",
                fontFamily: "var(--font-family-mono)",
                fontSize: "var(--text-sm)",
                color: "var(--cairn-text, var(--color-fg))",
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
                border: `1px solid ${type === t.value ? "var(--cairn-text, var(--color-fg))" : "var(--cairn-accent, var(--color-border))"}`,
                background: type === t.value ? "rgba(128,128,128,0.1)" : "transparent",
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
                border: `1px solid ${trackingPreset === preset.value ? "var(--cairn-text, var(--color-fg))" : "var(--cairn-accent, var(--color-border))"}`,
                background: trackingPreset === preset.value ? "rgba(128,128,128,0.1)" : "transparent",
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

      <section className="stack">
        <span className="text-xs text-muted uppercase">Theme</span>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: "var(--space-3)",
          }}
        >
          {(Object.keys(PRESET_THEMES) as Array<keyof typeof PRESET_THEMES>).map((key) => {
            const theme = PRESET_THEMES[key];
            const meta = PRESET_METADATA[key];
            return (
              <label
                key={key}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  padding: "var(--space-3)",
                  border: `1px solid ${themePreset === key ? "var(--cairn-text, var(--color-fg))" : "var(--cairn-accent, var(--color-border))"}`,
                  background: theme.backgroundColor,
                  color: theme.textColor,
                  cursor: "pointer",
                  fontFamily: FONT_STACKS[theme.fontFamily],
                }}
              >
                <input
                  type="radio"
                  name="theme"
                  value={key}
                  checked={themePreset === key}
                  onChange={() => setThemePreset(key)}
                  style={{ display: "none" }}
                  disabled={loading}
                />
                <span className="text-sm">{meta.label}</span>
                <span style={{ fontSize: "var(--font-size-xs)", color: theme.accentColor }}>
                  {meta.description}
                </span>
              </label>
            );
          })}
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
            checked={customizeTheme}
            onChange={(e) => {
              setCustomizeTheme(e.target.checked);
              if (e.target.checked) {
                // Pre-fill custom colors from selected preset
                setCustomColors({
                  backgroundColor: presetTheme.backgroundColor,
                  textColor: presetTheme.textColor,
                  accentColor: presetTheme.accentColor,
                  fontFamily: presetTheme.fontFamily,
                });
              }
            }}
            disabled={loading}
          />
          <span className="text-sm">Customize colors</span>
        </label>

        {customizeTheme && (
          <div className="stack" style={{ gap: "var(--space-3)" }}>
            <div className="row" style={{ gap: "var(--space-4)" }}>
              <div className="stack" style={{ gap: "var(--space-1)", flex: 1 }}>
                <label className="text-xs text-muted">Background</label>
                <input
                  type="color"
                  value={customColors.backgroundColor || presetTheme.backgroundColor}
                  onChange={(e) => setCustomColors({ ...customColors, backgroundColor: e.target.value })}
                  disabled={loading}
                  style={{ width: "100%", height: "2rem", cursor: "pointer" }}
                />
              </div>
              <div className="stack" style={{ gap: "var(--space-1)", flex: 1 }}>
                <label className="text-xs text-muted">Text</label>
                <input
                  type="color"
                  value={customColors.textColor || presetTheme.textColor}
                  onChange={(e) => setCustomColors({ ...customColors, textColor: e.target.value })}
                  disabled={loading}
                  style={{ width: "100%", height: "2rem", cursor: "pointer" }}
                />
              </div>
              <div className="stack" style={{ gap: "var(--space-1)", flex: 1 }}>
                <label className="text-xs text-muted">Accent</label>
                <input
                  type="color"
                  value={customColors.accentColor || presetTheme.accentColor}
                  onChange={(e) => setCustomColors({ ...customColors, accentColor: e.target.value })}
                  disabled={loading}
                  style={{ width: "100%", height: "2rem", cursor: "pointer" }}
                />
              </div>
            </div>
            <div className="stack" style={{ gap: "var(--space-1)" }}>
              <label className="text-xs text-muted">Font</label>
              <select
                value={customColors.fontFamily || presetTheme.fontFamily}
                onChange={(e) => setCustomColors({ ...customColors, fontFamily: e.target.value as ThemeConfig["fontFamily"] })}
                disabled={loading}
                style={{
                  padding: "var(--space-2) var(--space-3)",
                  border: "1px solid var(--color-border)",
                  background: "var(--color-bg)",
                  fontSize: "var(--font-size-sm)",
                }}
              >
                <option value="mono">Monospace</option>
                <option value="sans">Sans-serif</option>
                <option value="serif">Serif</option>
              </select>
            </div>
          </div>
        )}
      </section>

      <Button type="submit" isDisabled={loading || !name || !title}>
        {loading ? "Creating..." : "Create Cairn"}
      </Button>
    </form>
  );
}
