"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { TextArea } from "@/components/ui/TextArea";
import { PRESET_THEMES, PRESET_METADATA, FONT_STACKS } from "@/lib/themes";
import type { CairnDefinition, ThemeConfig } from "@cairn-garden/sdk";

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
  const [blessingEnabled, setBlessingEnabled] = useState(
    cairn.blessingConfig?.enabled ?? false
  );
  const [blessingText, setBlessingText] = useState(
    cairn.blessingConfig?.text || ""
  );
  const [blessingTrigger, setBlessingTrigger] = useState(
    cairn.blessingConfig?.trigger || "on-visit"
  );
  const [themePreset, setThemePreset] = useState<ThemeConfig["preset"]>(
    cairn.theme?.preset || "trail-dark"
  );
  const [customizeTheme, setCustomizeTheme] = useState(
    Boolean(
      cairn.theme?.backgroundColor ||
        cairn.theme?.textColor ||
        cairn.theme?.accentColor ||
        cairn.theme?.fontFamily
    )
  );
  const [customColors, setCustomColors] = useState({
    backgroundColor: cairn.theme?.backgroundColor || "",
    textColor: cairn.theme?.textColor || "",
    accentColor: cairn.theme?.accentColor || "",
    fontFamily: (cairn.theme?.fontFamily || "") as ThemeConfig["fontFamily"] | "",
  });
  const presetTheme = themePreset
    ? PRESET_THEMES[themePreset]
    : PRESET_THEMES["trail-dark"];

  const effectiveTheme = {
    backgroundColor:
      customizeTheme && customColors.backgroundColor
        ? customColors.backgroundColor
        : presetTheme.backgroundColor,
    textColor:
      customizeTheme && customColors.textColor
        ? customColors.textColor
        : presetTheme.textColor,
    accentColor:
      customizeTheme && customColors.accentColor
        ? customColors.accentColor
        : presetTheme.accentColor,
    fontFamily:
      customizeTheme && customColors.fontFamily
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
          blessingConfig: blessingEnabled
            ? {
                enabled: true,
                trigger: blessingTrigger,
                text: blessingText || cairn.blessingConfig?.text,
                symbol: cairn.blessingConfig?.symbol,
              }
            : { enabled: false },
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
      className="cairn-themed"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-6)",
        "--cairn-bg": effectiveTheme.backgroundColor,
        "--cairn-text": effectiveTheme.textColor,
        "--cairn-accent": effectiveTheme.accentColor,
        "--cairn-font":
          FONT_STACKS[effectiveTheme.fontFamily as keyof typeof FONT_STACKS],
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
            fontSize: "var(--text-sm)",
          }}
        >
          {error}
        </div>
      )}

      {success && (
        <div
          style={{
            padding: "var(--space-3)",
            border: "1px solid var(--color-success)",
            color: "var(--color-success)",
            fontSize: "var(--text-sm)",
          }}
        >
          Settings saved.
        </div>
      )}

      <section
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-4)",
        }}
      >
        <span className="meta" style={{ textTransform: "uppercase" }}>
          Basics
        </span>

        <Input
          label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          disabled={loading}
        />

        <div>
          <span className="meta" style={{ textTransform: "uppercase" }}>
            URL
          </span>
          <div
            style={{
              padding: "var(--space-3)",
              border:
                "1px solid var(--cairn-accent, var(--color-text-subtle))",
              background: "rgba(128,128,128,0.1)",
              fontFamily: "var(--font-mono)",
              fontSize: "var(--text-sm)",
              color: "var(--cairn-accent, var(--color-text-muted))",
              marginTop: "var(--space-2)",
            }}
          >
            cairn.garden/c/@{handle}/{cairn.name}
          </div>
          <p
            className="meta"
            style={{ marginTop: "var(--space-1)", marginBottom: 0 }}
          >
            URL name cannot be changed after planting.
          </p>
        </div>

        <TextArea
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          disabled={loading}
        />
      </section>

      <section
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-4)",
        }}
      >
        <span className="meta" style={{ textTransform: "uppercase" }}>
          Blessing
        </span>
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-3)",
            cursor: "pointer",
            fontSize: "var(--text-sm)",
          }}
        >
          <input
            type="checkbox"
            checked={blessingEnabled}
            onChange={(e) => setBlessingEnabled(e.target.checked)}
            disabled={loading}
          />
          <span>Grant blessings to visitors</span>
        </label>

        {blessingEnabled && (
          <>
            <Input
              label="Blessing text"
              value={blessingText}
              onChange={(e) => setBlessingText(e.target.value)}
              placeholder="May peace guide you"
              disabled={loading}
            />
            <div>
              <span className="meta" style={{ textTransform: "uppercase" }}>
                Trigger
              </span>
              <div
                style={{
                  display: "flex",
                  gap: "var(--space-2)",
                  marginTop: "var(--space-2)",
                }}
              >
                {(["on-visit", "on-token", "on-either"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setBlessingTrigger(t)}
                    disabled={loading}
                    style={{
                      padding: "var(--space-2) var(--space-3)",
                      background:
                        blessingTrigger === t
                          ? "rgba(160, 128, 96, 0.15)"
                          : "transparent",
                      border: `1px solid ${blessingTrigger === t ? "var(--color-accent)" : "var(--color-bg-deep)"}`,
                      color:
                        blessingTrigger === t
                          ? "var(--color-accent)"
                          : "var(--color-text-muted)",
                      fontFamily: "var(--font-mono)",
                      fontSize: "var(--text-xs)",
                      cursor: "pointer",
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </section>

      <section
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-4)",
        }}
      >
        <span className="meta" style={{ textTransform: "uppercase" }}>
          Theme
        </span>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, 1fr)",
            gap: "var(--space-3)",
          }}
        >
          {(
            Object.keys(PRESET_THEMES) as Array<keyof typeof PRESET_THEMES>
          ).map((key) => {
            const theme = PRESET_THEMES[key];
            const meta = PRESET_METADATA[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => setThemePreset(key)}
                disabled={loading}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  padding: "var(--space-3)",
                  border: `1px solid ${themePreset === key ? "var(--color-accent)" : "transparent"}`,
                  background: theme.backgroundColor,
                  color: theme.textColor,
                  cursor: "pointer",
                  fontFamily: FONT_STACKS[theme.fontFamily],
                  fontSize: "var(--text-sm)",
                  textAlign: "left",
                }}
              >
                <span>{meta.label}</span>
                <span
                  style={{
                    fontSize: "var(--text-xs)",
                    color: theme.accentColor,
                  }}
                >
                  {meta.description}
                </span>
              </button>
            );
          })}
        </div>

        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-3)",
            cursor: "pointer",
            fontSize: "var(--text-sm)",
          }}
        >
          <input
            type="checkbox"
            checked={customizeTheme}
            onChange={(e) => {
              setCustomizeTheme(e.target.checked);
              if (e.target.checked && !customColors.backgroundColor) {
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
          <span>Customize colors</span>
        </label>

        {customizeTheme && (
          <div style={{ display: "flex", gap: "var(--space-4)" }}>
            <div style={{ flex: 1 }}>
              <span className="meta">Background</span>
              <input
                type="color"
                value={
                  customColors.backgroundColor || presetTheme.backgroundColor
                }
                onChange={(e) =>
                  setCustomColors({
                    ...customColors,
                    backgroundColor: e.target.value,
                  })
                }
                disabled={loading}
                style={{
                  width: "100%",
                  height: "2rem",
                  cursor: "pointer",
                  marginTop: "var(--space-1)",
                }}
              />
            </div>
            <div style={{ flex: 1 }}>
              <span className="meta">Text</span>
              <input
                type="color"
                value={customColors.textColor || presetTheme.textColor}
                onChange={(e) =>
                  setCustomColors({
                    ...customColors,
                    textColor: e.target.value,
                  })
                }
                disabled={loading}
                style={{
                  width: "100%",
                  height: "2rem",
                  cursor: "pointer",
                  marginTop: "var(--space-1)",
                }}
              />
            </div>
            <div style={{ flex: 1 }}>
              <span className="meta">Accent</span>
              <input
                type="color"
                value={customColors.accentColor || presetTheme.accentColor}
                onChange={(e) =>
                  setCustomColors({
                    ...customColors,
                    accentColor: e.target.value,
                  })
                }
                disabled={loading}
                style={{
                  width: "100%",
                  height: "2rem",
                  cursor: "pointer",
                  marginTop: "var(--space-1)",
                }}
              />
            </div>
          </div>
        )}
      </section>

      <div style={{ display: "flex", gap: "var(--space-3)" }}>
        <Button type="submit" disabled={loading || !title}>
          {loading ? "Saving..." : "Save changes"}
        </Button>
        <Button
          variant="secondary"
          type="button"
          onClick={() => router.push(`/c/${handle}/${cairn.name}`)}
          disabled={loading}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
