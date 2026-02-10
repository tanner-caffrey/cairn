"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, TextArea } from "@/components/srcl";
import { PRESET_THEMES, PRESET_METADATA, FONT_STACKS } from "@/lib/themes";
import type { CairnDefinition, ThemeConfig } from "@cairn-garden/sdk";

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
  const [themePreset, setThemePreset] = useState<ThemeConfig["preset"]>(
    cairn.theme?.preset || "default"
  );
  const [customizeTheme, setCustomizeTheme] = useState(
    Boolean(cairn.theme?.backgroundColor || cairn.theme?.textColor || cairn.theme?.accentColor || cairn.theme?.fontFamily)
  );
  const [customColors, setCustomColors] = useState({
    backgroundColor: cairn.theme?.backgroundColor || "",
    textColor: cairn.theme?.textColor || "",
    accentColor: cairn.theme?.accentColor || "",
    fontFamily: (cairn.theme?.fontFamily || "") as ThemeConfig["fontFamily"] | "",
  });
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
    <form
      onSubmit={handleSubmit}
      className="stack cairn-themed"
      style={{
        gap: "var(--space-6)",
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
              border: "1px solid var(--cairn-accent, var(--color-border))",
              background: "rgba(128,128,128,0.1)",
              fontFamily: "var(--font-family-mono)",
              fontSize: "var(--text-sm)",
              color: "var(--cairn-accent, var(--color-text-muted))",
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
              if (e.target.checked && !customColors.backgroundColor) {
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
