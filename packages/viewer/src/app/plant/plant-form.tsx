"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { TextArea } from "@/components/ui/TextArea";
import { ImageUpload } from "@/components/ImageUpload";
import { PRESET_THEMES, PRESET_METADATA, FONT_STACKS } from "@/lib/themes";
import type { BlobRef, ThemeConfig } from "@cairn-garden/sdk";
import styles from "./plant-form.module.css";

const SUGGESTED_TAGS = [
  "memorial",
  "landmark",
  "contemplative",
  "personal",
  "silly",
  "sacred",
];

const TOKEN_SYMBOLS = [
  { value: "stone", label: "Stone", icon: "●" },
  { value: "flower", label: "Flower", icon: "✿" },
  { value: "candle", label: "Candle", icon: "◉" },
  { value: "leaf", label: "Leaf", icon: "❧" },
];

const BLESSING_TRIGGERS = [
  { value: "on-visit", label: "On visit", description: "When someone visits" },
  { value: "on-token", label: "On token", description: "When someone leaves a token" },
  { value: "on-either", label: "Either", description: "On visit or token" },
];

export function PlantForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Basic info
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imagery, setImagery] = useState<BlobRef | null>(null);
  const [imageAlt, setImageAlt] = useState("");

  // Tags
  const [tags, setTags] = useState<string[]>([]);
  const [customTag, setCustomTag] = useState("");

  // Token config
  const [defaultSymbol, setDefaultSymbol] = useState("stone");
  const [tokenPrompt, setTokenPrompt] = useState("");

  // Blessing config
  const [blessingEnabled, setBlessingEnabled] = useState(false);
  const [blessingTrigger, setBlessingTrigger] = useState("on-visit");
  const [blessingText, setBlessingText] = useState("");
  const [blessingSymbol, setBlessingSymbol] = useState("✦");

  // Theme
  const [themePreset, setThemePreset] = useState<ThemeConfig["preset"]>("trail-dark");
  const [customizeTheme, setCustomizeTheme] = useState(false);
  const [customColors, setCustomColors] = useState({
    backgroundColor: "",
    textColor: "",
    accentColor: "",
    fontFamily: "" as ThemeConfig["fontFamily"] | "",
  });

  const presetTheme = themePreset ? PRESET_THEMES[themePreset] : PRESET_THEMES["trail-dark"];

  const toggleTag = (tag: string) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const addCustomTag = () => {
    const trimmed = customTag.trim().toLowerCase();
    if (trimmed && !tags.includes(trimmed)) {
      setTags((prev) => [...prev, trimmed]);
      setCustomTag("");
    }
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
          description: description || undefined,
          imagery: imagery || undefined,
          imageAlt: imageAlt || undefined,
          tags: tags.length > 0 ? tags : undefined,
          tokenConfig: {
            defaultSymbol,
            allowText: true,
            allowImage: true,
            allowLink: true,
            prompt: tokenPrompt || undefined,
          },
          blessingConfig: blessingEnabled
            ? {
                enabled: true,
                trigger: blessingTrigger,
                text: blessingText || undefined,
                symbol: blessingSymbol || undefined,
              }
            : undefined,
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
        throw new Error(data.error || "Failed to plant cairn");
      }

      router.push("/journal");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      {error && <div className={styles.error}>{error}</div>}

      {/* Basic info */}
      <section className={styles.section}>
        <h2 className={styles.sectionLabel}>Basics</h2>

        <Input
          label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Forest Shrine"
          required
          disabled={loading}
        />

        <div className={styles.urlField}>
          <span className={styles.urlPrefix}>cairn.garden/c/@you/</span>
          <input
            type="text"
            value={name}
            onChange={(e) =>
              setName(
                e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-")
              )
            }
            placeholder="forest-shrine"
            required
            disabled={loading}
            pattern="[a-z0-9-]+"
            className={styles.urlInput}
          />
        </div>

        <TextArea
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="A quiet place in the digital woods..."
          rows={3}
          disabled={loading}
        />

        <div>
          <span className={styles.fieldLabel}>Image</span>
          <ImageUpload
            onUpload={setImagery}
            onRemove={() => setImagery(null)}
            currentBlob={imagery}
            disabled={loading}
          />
          {imagery && (
            <Input
              label="Image description"
              value={imageAlt}
              onChange={(e) => setImageAlt(e.target.value)}
              placeholder="A forest clearing with sunlight..."
              disabled={loading}
            />
          )}
        </div>
      </section>

      {/* Tags */}
      <section className={styles.section}>
        <h2 className={styles.sectionLabel}>Tags</h2>
        <div className={styles.tagGrid}>
          {SUGGESTED_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              className={`${styles.tagOption}${tags.includes(tag) ? ` ${styles.tagSelected}` : ""}`}
              onClick={() => toggleTag(tag)}
              disabled={loading}
            >
              {tag}
            </button>
          ))}
        </div>
        <div className={styles.customTagRow}>
          <input
            type="text"
            value={customTag}
            onChange={(e) => setCustomTag(e.target.value)}
            placeholder="Add custom tag..."
            className={styles.urlInput}
            disabled={loading}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustomTag();
              }
            }}
          />
          <Button
            type="button"
            variant="ghost"
            onClick={addCustomTag}
            disabled={loading || !customTag.trim()}
          >
            Add
          </Button>
        </div>
      </section>

      {/* Token config */}
      <section className={styles.section}>
        <h2 className={styles.sectionLabel}>Tokens</h2>
        <span className={styles.fieldLabel}>Default symbol</span>
        <div className={styles.symbolGrid}>
          {TOKEN_SYMBOLS.map((sym) => (
            <button
              key={sym.value}
              type="button"
              className={`${styles.symbolOption}${defaultSymbol === sym.value ? ` ${styles.symbolSelected}` : ""}`}
              onClick={() => setDefaultSymbol(sym.value)}
              disabled={loading}
            >
              <span className={styles.symbolIcon}>{sym.icon}</span>
              <span>{sym.label}</span>
            </button>
          ))}
        </div>

        <Input
          label="Token prompt"
          value={tokenPrompt}
          onChange={(e) => setTokenPrompt(e.target.value)}
          placeholder="Leave a token..."
          disabled={loading}
        />
      </section>

      {/* Blessing config */}
      <section className={styles.section}>
        <h2 className={styles.sectionLabel}>Blessing</h2>
        <label className={styles.checkboxRow}>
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
            <span className={styles.fieldLabel}>Trigger</span>
            <div className={styles.triggerGrid}>
              {BLESSING_TRIGGERS.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  className={`${styles.tagOption}${blessingTrigger === t.value ? ` ${styles.tagSelected}` : ""}`}
                  onClick={() => setBlessingTrigger(t.value)}
                  disabled={loading}
                >
                  <div>{t.label}</div>
                  <div className={styles.triggerDesc}>{t.description}</div>
                </button>
              ))}
            </div>

            <Input
              label="Blessing text"
              value={blessingText}
              onChange={(e) => setBlessingText(e.target.value)}
              placeholder="May the forest guide your path"
              disabled={loading}
            />

            <Input
              label="Blessing symbol"
              value={blessingSymbol}
              onChange={(e) => setBlessingSymbol(e.target.value)}
              placeholder="✦"
              disabled={loading}
            />
          </>
        )}
      </section>

      {/* Theme */}
      <section className={styles.section}>
        <h2 className={styles.sectionLabel}>Theme</h2>
        <div className={styles.themeGrid}>
          {(
            Object.keys(PRESET_THEMES) as Array<keyof typeof PRESET_THEMES>
          ).map((key) => {
            const theme = PRESET_THEMES[key];
            const meta = PRESET_METADATA[key];
            return (
              <button
                key={key}
                type="button"
                className={`${styles.themeOption}${themePreset === key ? ` ${styles.themeSelected}` : ""}`}
                onClick={() => setThemePreset(key)}
                disabled={loading}
                style={{
                  backgroundColor: theme.backgroundColor,
                  color: theme.textColor,
                  fontFamily: FONT_STACKS[theme.fontFamily],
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

        <label className={styles.checkboxRow}>
          <input
            type="checkbox"
            checked={customizeTheme}
            onChange={(e) => {
              setCustomizeTheme(e.target.checked);
              if (e.target.checked) {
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
          <div className={styles.colorRow}>
            <div className={styles.colorField}>
              <span className={styles.fieldLabel}>Background</span>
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
                className={styles.colorInput}
              />
            </div>
            <div className={styles.colorField}>
              <span className={styles.fieldLabel}>Text</span>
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
                className={styles.colorInput}
              />
            </div>
            <div className={styles.colorField}>
              <span className={styles.fieldLabel}>Accent</span>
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
                className={styles.colorInput}
              />
            </div>
          </div>
        )}
      </section>

      <Button type="submit" disabled={loading || !name || !title}>
        {loading ? "Planting..." : "Plant this cairn"}
      </Button>
    </form>
  );
}
