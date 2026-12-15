"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import {
  CairnFormFields,
  createInitialCairnFormState,
  buildThemeConfigFromState,
  buildCharmConfigFromState,
} from "@/components/cairn/CairnFormFields";
import type { CairnDefinition } from "@cairn-garden/sdk";

interface SettingsFormProps {
  cairnUri: string;
  cairn: CairnDefinition;
  handle: string;
}

export function SettingsForm({ cairnUri, cairn, handle }: SettingsFormProps) {
  const router = useRouter();
  const [state, setState] = useState(() => createInitialCairnFormState(cairn));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Two-step delete confirmation state
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!state.title.trim()) return;

    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      const res = await fetch("/api/cairns/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cairnUri,
          title: state.title.trim(),
          description: state.description.trim(),
          imagery: state.imagery === null ? null : state.imagery,
          imageAlt: state.imagery ? state.imageAlt.trim() || null : null,
          tags: state.tags,
          visibility: state.visibility,
          moderation: { mode: state.moderationMode },
          tokenConfig: {
            defaultSymbol: state.defaultSymbol,
            visitorChoosesSymbol: state.visitorChoosesSymbol,
            allowText: state.allowText,
            allowImage: state.allowImage,
            allowLink: state.allowLink,
            prompt: state.tokenPrompt.trim() || undefined,
          },
          charmConfig: buildCharmConfigFromState(state),
          theme: buildThemeConfigFromState(state),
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

  const handleDelete = async () => {
    setDeleting(true);
    setDeleteError(null);

    try {
      const res = await fetch("/api/cairns/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cairnUri }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to delete cairn");
      }

      router.push("/journal");
      router.refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete cairn");
      setDeleting(false);
    }
  };

  const busy = loading || deleting;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-8)" }}>
      <form
        onSubmit={handleSubmit}
        style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}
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

        <CairnFormFields
          mode="settings"
          state={state}
          onChange={(updater) => {
            setSuccess(false);
            setState(updater);
          }}
          handle={handle}
          disabled={busy}
        />

        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
          <Button type="submit" disabled={busy || !state.title.trim()}>
            {loading ? "Saving..." : "Save changes"}
          </Button>
          <Button
            variant="secondary"
            type="button"
            onClick={() =>
              router.push(
                `/c/${encodeURIComponent(handle)}/${encodeURIComponent(cairn.name)}`
              )
            }
            disabled={busy}
          >
            Cancel
          </Button>
        </div>
      </form>

      {/* Danger Zone */}
      <section
        style={{
          padding: "var(--space-6)",
          background: "var(--color-bg-subtle)",
          border: "1px solid var(--color-error)",
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-4)",
        }}
      >
        <h2
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "var(--text-xs)",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "var(--color-error)",
            margin: 0,
          }}
        >
          Danger Zone
        </h2>

        <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>
          Deleting this cairn removes its definition record from your ATProto repository
          and clears its short link. Visits and tokens stored in visitors&apos; own
          repositories remain theirs.
        </p>

        {deleteError && (
          <div
            style={{
              padding: "var(--space-3)",
              border: "1px solid var(--color-error)",
              color: "var(--color-error)",
              fontSize: "var(--text-sm)",
            }}
          >
            {deleteError}
          </div>
        )}

        {!confirmingDelete ? (
          <div>
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setConfirmingDelete(true);
              }}
              disabled={busy}
              style={{
                padding: "var(--space-3) var(--space-6)",
                background: "transparent",
                border: "1px solid var(--color-error)",
                color: "var(--color-error)",
                fontFamily: "var(--font-mono)",
                fontSize: "var(--text-sm)",
                letterSpacing: "0.03em",
                cursor: busy ? "not-allowed" : "pointer",
                opacity: busy ? 0.4 : 1,
              }}
            >
              Delete this cairn
            </button>
          </div>
        ) : (
          <div
            style={{
              padding: "var(--space-4)",
              background: "var(--color-bg)",
              border: "1px solid var(--color-error)",
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-3)",
            }}
          >
            <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text)" }}>
              Are you sure you want to permanently delete{" "}
              <strong>{cairn.title}</strong> (<code>/{cairn.name}</code>)? This cannot be
              undone.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
              <button
                type="button"
                onClick={handleDelete}
                disabled={busy}
                style={{
                  padding: "var(--space-3) var(--space-6)",
                  background: "var(--color-error)",
                  border: "1px solid var(--color-error)",
                  color: "#FFFFFF",
                  fontFamily: "var(--font-mono)",
                  fontSize: "var(--text-sm)",
                  letterSpacing: "0.03em",
                  cursor: busy ? "not-allowed" : "pointer",
                  opacity: busy ? 0.5 : 1,
                }}
              >
                {deleting ? "Deleting..." : "Yes, delete cairn"}
              </button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setConfirmingDelete(false);
                  setDeleteError(null);
                }}
                disabled={busy}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
