"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { TextArea } from "@/components/ui/TextArea";
import { ImageUpload } from "@/components/ImageUpload";
import {
  PRESET_THEMES,
  PRESET_METADATA,
  FONT_STACKS,
  type ThemePreset,
} from "@/lib/themes";
import type {
  BlobRef,
  CairnDefinition,
  CharmConfig,
  ThemeConfig,
} from "@cairn-garden/sdk";
import styles from "./CairnFormFields.module.css";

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
] as const;

const CHARM_TRIGGERS: Array<{
  value: NonNullable<CharmConfig["trigger"]>;
  label: string;
  description: string;
}> = [
  { value: "on-visit", label: "On visit", description: "When someone visits" },
  { value: "on-token", label: "On token", description: "When leaving a token" },
  { value: "on-either", label: "Either", description: "On visit or token" },
];

const FONT_OPTIONS: Array<{
  value: NonNullable<ThemeConfig["fontFamily"]>;
  label: string;
  description: string;
}> = [
  { value: "sans", label: "Sans", description: "Clean modern sans-serif" },
  { value: "serif", label: "Serif", description: "Warm editorial serif" },
  { value: "mono", label: "Mono", description: "Quiet trail monospace" },
];

export interface CairnFormState {
  // Basics
  name: string;
  title: string;
  description: string;
  imagery: BlobRef | null;
  imageAlt: string;

  // Tags
  tags: string[];

  // Visibility & Moderation
  visibility: "public" | "unlisted";
  moderationMode: "review" | "open";

  // Tokens
  defaultSymbol: string;
  visitorChoosesSymbol: boolean;
  allowText: boolean;
  allowImage: boolean;
  allowLink: boolean;
  tokenPrompt: string;

  // Charm
  charmEnabled: boolean;
  charmTrigger: NonNullable<CharmConfig["trigger"]>;
  charmText: string;
  charmSymbol: string;

  // Theme
  themePreset: ThemePreset;
  customizeColors: boolean;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  fontFamily: NonNullable<ThemeConfig["fontFamily"]>;
}

export function createInitialCairnFormState(cairn?: CairnDefinition): CairnFormState {
  const presetKey: ThemePreset =
    cairn?.theme?.preset && cairn.theme.preset in PRESET_THEMES
      ? (cairn.theme.preset as ThemePreset)
      : "trail-dark";
  const presetTheme = PRESET_THEMES[presetKey];

  const hasCustomColors = Boolean(
    cairn?.theme?.backgroundColor ||
      cairn?.theme?.textColor ||
      cairn?.theme?.accentColor
  );

  return {
    name: cairn?.name || "",
    title: cairn?.title || "",
    description: cairn?.description || "",
    imagery: cairn?.imagery ?? null,
    imageAlt: cairn?.imageAlt || "",

    tags: cairn?.tags ? [...cairn.tags] : [],

    visibility: cairn?.visibility === "unlisted" ? "unlisted" : "public",
    moderationMode: cairn?.moderation?.mode === "open" ? "open" : "review",

    defaultSymbol: cairn?.tokenConfig?.defaultSymbol || "stone",
    visitorChoosesSymbol: cairn?.tokenConfig?.visitorChoosesSymbol ?? true,
    allowText: cairn?.tokenConfig?.allowText ?? true,
    allowImage: cairn?.tokenConfig?.allowImage ?? false,
    allowLink: cairn?.tokenConfig?.allowLink ?? false,
    tokenPrompt: cairn?.tokenConfig?.prompt || "",

    charmEnabled: cairn?.charmConfig?.enabled ?? false,
    charmTrigger: cairn?.charmConfig?.trigger || "on-visit",
    charmText: cairn?.charmConfig?.text || "",
    charmSymbol: cairn?.charmConfig?.symbol || "✦",

    themePreset: presetKey,
    customizeColors: hasCustomColors,
    backgroundColor: cairn?.theme?.backgroundColor || presetTheme.backgroundColor,
    textColor: cairn?.theme?.textColor || presetTheme.textColor,
    accentColor: cairn?.theme?.accentColor || presetTheme.accentColor,
    fontFamily: cairn?.theme?.fontFamily || presetTheme.fontFamily,
  };
}

export function buildThemeConfigFromState(state: CairnFormState): ThemeConfig {
  const presetTheme = PRESET_THEMES[state.themePreset];
  return {
    preset: state.themePreset,
    backgroundColor: state.customizeColors
      ? state.backgroundColor.trim() || presetTheme.backgroundColor
      : undefined,
    textColor: state.customizeColors
      ? state.textColor.trim() || presetTheme.textColor
      : undefined,
    accentColor: state.customizeColors
      ? state.accentColor.trim() || presetTheme.accentColor
      : undefined,
    fontFamily: state.fontFamily,
  };
}

export function buildCharmConfigFromState(state: CairnFormState): CharmConfig {
  if (!state.charmEnabled) {
    return { enabled: false };
  }
  return {
    enabled: true,
    trigger: state.charmTrigger,
    text: state.charmText.trim() || undefined,
    symbol: state.charmSymbol.trim() || undefined,
  };
}

export function normalizeCairnSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

interface CairnFormFieldsProps {
  mode: "raise" | "settings";
  state: CairnFormState;
  onChange: (updater: (prev: CairnFormState) => CairnFormState) => void;
  handle?: string;
  disabled?: boolean;
}

export function CairnFormFields({
  mode,
  state,
  onChange,
  handle,
  disabled = false,
}: CairnFormFieldsProps) {
  const [customTag, setCustomTag] = useState("");

  const presetTheme = PRESET_THEMES[state.themePreset];
  const effectiveBg = state.customizeColors
    ? state.backgroundColor || presetTheme.backgroundColor
    : presetTheme.backgroundColor;
  const effectiveText = state.customizeColors
    ? state.textColor || presetTheme.textColor
    : presetTheme.textColor;
  const effectiveAccent = state.customizeColors
    ? state.accentColor || presetTheme.accentColor
    : presetTheme.accentColor;

  const extraTags = state.tags.filter((t) => !SUGGESTED_TAGS.includes(t));

  const toggleTag = (tag: string) => {
    onChange((prev) => ({
      ...prev,
      tags: prev.tags.includes(tag)
        ? prev.tags.filter((t) => t !== tag)
        : [...prev.tags, tag],
    }));
  };

  const addCustomTag = () => {
    const trimmed = customTag.trim().toLowerCase();
    if (!trimmed) return;
    if (!state.tags.includes(trimmed)) {
      onChange((prev) => ({ ...prev, tags: [...prev.tags, trimmed] }));
    }
    setCustomTag("");
  };

  const handleSelectPreset = (key: ThemePreset) => {
    const nextPreset = PRESET_THEMES[key];
    onChange((prev) => ({
      ...prev,
      themePreset: key,
      fontFamily: nextPreset.fontFamily,
      backgroundColor: prev.customizeColors
        ? prev.backgroundColor
        : nextPreset.backgroundColor,
      textColor: prev.customizeColors ? prev.textColor : nextPreset.textColor,
      accentColor: prev.customizeColors
        ? prev.accentColor
        : nextPreset.accentColor,
    }));
  };

  const displayHandle = handle ? handle.replace(/^@/, "") : "you";

  return (
    <div className={styles.sections}>
      {/* Basics */}
      <section className={styles.section}>
        <h2 className={styles.sectionLabel}>Basics</h2>

        <Input
          label="Title"
          value={state.title}
          onChange={(e) => onChange((prev) => ({ ...prev, title: e.target.value }))}
          placeholder="Forest Shrine"
          required
          disabled={disabled}
        />

        {mode === "raise" ? (
          <div className={styles.fieldGroup}>
            <label htmlFor="cairn-slug-input" className={styles.fieldLabel}>
              URL slug
            </label>
            <div className={styles.urlField}>
              <span className={styles.urlPrefix}>
                cairn.garden/c/@{displayHandle}/
              </span>
              <input
                id="cairn-slug-input"
                type="text"
                value={state.name}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    name: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
                  }))
                }
                placeholder="forest-shrine"
                required
                disabled={disabled}
                pattern="[a-z0-9-]+"
                className={styles.urlInput}
              />
            </div>
            <p className={styles.hint}>
              Lowercase letters, numbers, and hyphens. Cannot be changed after raising.
            </p>
          </div>
        ) : (
          <div className={styles.fieldGroup}>
            <span className={styles.fieldLabel}>URL</span>
            <div className={styles.urlReadOnly}>
              cairn.garden/c/@{displayHandle}/{state.name}
            </div>
            <p className={styles.hint}>URL slug cannot be changed after raising.</p>
          </div>
        )}

        <TextArea
          label="Description"
          value={state.description}
          onChange={(e) =>
            onChange((prev) => ({ ...prev, description: e.target.value }))
          }
          placeholder="A quiet place in the digital woods..."
          rows={3}
          disabled={disabled}
        />

        <div className={styles.fieldGroup}>
          <span className={styles.fieldLabel}>Image</span>
          <ImageUpload
            onUpload={(blob) => onChange((prev) => ({ ...prev, imagery: blob }))}
            onRemove={() =>
              onChange((prev) => ({ ...prev, imagery: null, imageAlt: "" }))
            }
            currentBlob={state.imagery}
            disabled={disabled}
          />
          {state.imagery && (
            <div style={{ marginTop: "var(--space-2)" }}>
              <Input
                label="Image alt text"
                value={state.imageAlt}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, imageAlt: e.target.value }))
                }
                placeholder="A mossy stone cairn beside a quiet stream"
                disabled={disabled}
              />
            </div>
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
              className={`${styles.tagOption}${state.tags.includes(tag) ? ` ${styles.tagSelected}` : ""}`}
              onClick={() => toggleTag(tag)}
              disabled={disabled}
            >
              {tag}
            </button>
          ))}
          {extraTags.map((tag) => (
            <button
              key={tag}
              type="button"
              className={`${styles.tagOption} ${styles.tagSelected}`}
              onClick={() => toggleTag(tag)}
              disabled={disabled}
              title="Click to remove tag"
            >
              {tag} ×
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
            disabled={disabled}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustomTag();
              }
            }}
          />
          <Button
            type="button"
            variant="secondary"
            onClick={addCustomTag}
            disabled={disabled || !customTag.trim()}
          >
            Add
          </Button>
        </div>
      </section>

      {/* Visibility */}
      <section className={styles.section}>
        <h2 className={styles.sectionLabel}>Visibility</h2>
        <div className={styles.choiceGridTwo}>
          <button
            type="button"
            className={`${styles.choiceCard}${state.visibility === "public" ? ` ${styles.choiceCardSelected}` : ""}`}
            onClick={() => onChange((prev) => ({ ...prev, visibility: "public" }))}
            disabled={disabled}
          >
            <span className={styles.choiceTitle}>Public</span>
            <span className={styles.choiceDesc}>
              Discoverable on the Trail and open to visitors.
            </span>
          </button>
          <button
            type="button"
            className={`${styles.choiceCard}${state.visibility === "unlisted" ? ` ${styles.choiceCardSelected}` : ""}`}
            onClick={() => onChange((prev) => ({ ...prev, visibility: "unlisted" }))}
            disabled={disabled}
          >
            <span className={styles.choiceTitle}>Unlisted</span>
            <span className={styles.choiceDesc}>
              Hidden from Trail discovery; reachable via direct link, QR, or NFC.
            </span>
          </button>
        </div>
      </section>

      {/* Moderation */}
      <section className={styles.section}>
        <h2 className={styles.sectionLabel}>Moderation</h2>
        <div className={styles.choiceGridTwo}>
          <button
            type="button"
            className={`${styles.choiceCard}${state.moderationMode === "review" ? ` ${styles.choiceCardSelected}` : ""}`}
            onClick={() =>
              onChange((prev) => ({ ...prev, moderationMode: "review" }))
            }
            disabled={disabled}
          >
            <span className={styles.choiceTitle}>Review</span>
            <span className={styles.choiceDesc}>
              Approve visitor tokens before they appear publicly on your cairn.
            </span>
          </button>
          <button
            type="button"
            className={`${styles.choiceCard}${state.moderationMode === "open" ? ` ${styles.choiceCardSelected}` : ""}`}
            onClick={() => onChange((prev) => ({ ...prev, moderationMode: "open" }))}
            disabled={disabled}
          >
            <span className={styles.choiceTitle}>Open</span>
            <span className={styles.choiceDesc}>
              Tokens appear right away; you can hide any token at any time.
            </span>
          </button>
        </div>
      </section>

      {/* Tokens */}
      <section className={styles.section}>
        <h2 className={styles.sectionLabel}>Tokens</h2>

        <div className={styles.fieldGroup}>
          <span className={styles.fieldLabel}>Default symbol</span>
          <div className={styles.symbolGrid}>
            {TOKEN_SYMBOLS.map((sym) => (
              <button
                key={sym.value}
                type="button"
                className={`${styles.symbolOption}${state.defaultSymbol === sym.value ? ` ${styles.symbolSelected}` : ""}`}
                onClick={() =>
                  onChange((prev) => ({ ...prev, defaultSymbol: sym.value }))
                }
                disabled={disabled}
              >
                <span className={styles.symbolIcon}>{sym.icon}</span>
                <span>{sym.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={styles.checkboxList}>
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={state.visitorChoosesSymbol}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  visitorChoosesSymbol: e.target.checked,
                }))
              }
              disabled={disabled}
            />
            <span>Let visitors choose their own symbol</span>
          </label>

          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={state.allowText}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, allowText: e.target.checked }))
              }
              disabled={disabled}
            />
            <span>Allow written notes</span>
          </label>

          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={state.allowImage}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, allowImage: e.target.checked }))
              }
              disabled={disabled}
            />
            <span>Allow image uploads</span>
          </label>

          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={state.allowLink}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, allowLink: e.target.checked }))
              }
              disabled={disabled}
            />
            <span>Allow external links (https://)</span>
          </label>
        </div>

        <Input
          label="Token prompt"
          value={state.tokenPrompt}
          onChange={(e) =>
            onChange((prev) => ({ ...prev, tokenPrompt: e.target.value }))
          }
          placeholder="Leave a stone or a quiet word..."
          disabled={disabled}
        />
      </section>

      {/* Charm */}
      <section className={styles.section}>
        <h2 className={styles.sectionLabel}>Charm</h2>
        <label className={styles.checkboxRow}>
          <input
            type="checkbox"
            checked={state.charmEnabled}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, charmEnabled: e.target.checked }))
            }
            disabled={disabled}
          />
          <span>Grant a charm to visitors</span>
        </label>

        {state.charmEnabled && (
          <>
            <div className={styles.fieldGroup}>
              <span className={styles.fieldLabel}>Trigger</span>
              <div className={styles.choiceGridThree}>
                {CHARM_TRIGGERS.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    className={`${styles.choiceCard}${state.charmTrigger === t.value ? ` ${styles.choiceCardSelected}` : ""}`}
                    onClick={() =>
                      onChange((prev) => ({ ...prev, charmTrigger: t.value }))
                    }
                    disabled={disabled}
                  >
                    <span className={styles.choiceTitle}>{t.label}</span>
                    <span className={styles.choiceDesc}>{t.description}</span>
                  </button>
                ))}
              </div>
            </div>

            <Input
              label="Charm text"
              value={state.charmText}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, charmText: e.target.value }))
              }
              placeholder="May the trail stay clear ahead"
              disabled={disabled}
            />

            <Input
              label="Charm symbol"
              value={state.charmSymbol}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, charmSymbol: e.target.value }))
              }
              placeholder="✦"
              maxLength={10}
              disabled={disabled}
            />
          </>
        )}
      </section>

      {/* Theme */}
      <section className={styles.section}>
        <h2 className={styles.sectionLabel}>Theme</h2>

        <div className={styles.themeGrid}>
          {(Object.keys(PRESET_THEMES) as ThemePreset[]).map((key) => {
            const theme = PRESET_THEMES[key];
            const meta = PRESET_METADATA[key];
            return (
              <button
                key={key}
                type="button"
                className={`${styles.themeOption}${state.themePreset === key ? ` ${styles.themeSelected}` : ""}`}
                onClick={() => handleSelectPreset(key)}
                disabled={disabled}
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

        <div className={styles.fieldGroup}>
          <span className={styles.fieldLabel}>Font family</span>
          <div className={styles.choiceGridThree}>
            {FONT_OPTIONS.map((font) => (
              <button
                key={font.value}
                type="button"
                className={`${styles.choiceCard}${state.fontFamily === font.value ? ` ${styles.choiceCardSelected}` : ""}`}
                onClick={() =>
                  onChange((prev) => ({ ...prev, fontFamily: font.value }))
                }
                disabled={disabled}
                style={{ fontFamily: FONT_STACKS[font.value] }}
              >
                <span className={styles.choiceTitle}>{font.label}</span>
                <span className={styles.choiceDesc}>{font.description}</span>
              </button>
            ))}
          </div>
        </div>

        <label className={styles.checkboxRow}>
          <input
            type="checkbox"
            checked={state.customizeColors}
            onChange={(e) => {
              const checked = e.target.checked;
              onChange((prev) => ({
                ...prev,
                customizeColors: checked,
                backgroundColor: checked
                  ? prev.backgroundColor || presetTheme.backgroundColor
                  : presetTheme.backgroundColor,
                textColor: checked
                  ? prev.textColor || presetTheme.textColor
                  : presetTheme.textColor,
                accentColor: checked
                  ? prev.accentColor || presetTheme.accentColor
                  : presetTheme.accentColor,
              }));
            }}
            disabled={disabled}
          />
          <span>Customize hex colors</span>
        </label>

        {state.customizeColors && (
          <div className={styles.colorRow}>
            <div className={styles.colorField}>
              <span className={styles.fieldLabel}>Background</span>
              <div className={styles.colorControl}>
                <input
                  type="color"
                  aria-label="Background color picker"
                  value={
                    /^#[0-9a-fA-F]{6}$/.test(state.backgroundColor)
                      ? state.backgroundColor
                      : presetTheme.backgroundColor
                  }
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      backgroundColor: e.target.value,
                    }))
                  }
                  disabled={disabled}
                  className={styles.colorInput}
                />
                <input
                  type="text"
                  aria-label="Background hex color"
                  value={state.backgroundColor}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      backgroundColor: e.target.value,
                    }))
                  }
                  placeholder={presetTheme.backgroundColor}
                  disabled={disabled}
                  className={styles.hexInput}
                />
              </div>
            </div>

            <div className={styles.colorField}>
              <span className={styles.fieldLabel}>Text</span>
              <div className={styles.colorControl}>
                <input
                  type="color"
                  aria-label="Text color picker"
                  value={
                    /^#[0-9a-fA-F]{6}$/.test(state.textColor)
                      ? state.textColor
                      : presetTheme.textColor
                  }
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, textColor: e.target.value }))
                  }
                  disabled={disabled}
                  className={styles.colorInput}
                />
                <input
                  type="text"
                  aria-label="Text hex color"
                  value={state.textColor}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, textColor: e.target.value }))
                  }
                  placeholder={presetTheme.textColor}
                  disabled={disabled}
                  className={styles.hexInput}
                />
              </div>
            </div>

            <div className={styles.colorField}>
              <span className={styles.fieldLabel}>Accent</span>
              <div className={styles.colorControl}>
                <input
                  type="color"
                  aria-label="Accent color picker"
                  value={
                    /^#[0-9a-fA-F]{6}$/.test(state.accentColor)
                      ? state.accentColor
                      : presetTheme.accentColor
                  }
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, accentColor: e.target.value }))
                  }
                  disabled={disabled}
                  className={styles.colorInput}
                />
                <input
                  type="text"
                  aria-label="Accent hex color"
                  value={state.accentColor}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, accentColor: e.target.value }))
                  }
                  placeholder={presetTheme.accentColor}
                  disabled={disabled}
                  className={styles.hexInput}
                />
              </div>
            </div>
          </div>
        )}

        {/* Live theme preview */}
        <div
          className={styles.themePreview}
          style={{
            backgroundColor: effectiveBg,
            color: effectiveText,
            fontFamily: FONT_STACKS[state.fontFamily],
            borderColor: effectiveAccent,
          }}
        >
          <span
            style={{
              fontSize: "var(--text-xs)",
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: effectiveAccent,
            }}
          >
            Preview
          </span>
          <strong style={{ fontSize: "var(--text-lg)", fontWeight: 400 }}>
            {state.title.trim() || "Forest Shrine"}
          </strong>
          <span style={{ fontSize: "var(--text-sm)", opacity: 0.85 }}>
            {state.description.trim() || "A quiet waypoint along the trail."}
          </span>
        </div>
      </section>
    </div>
  );
}
