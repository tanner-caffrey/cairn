"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import {
  CairnFormFields,
  createInitialCairnFormState,
  buildThemeConfigFromState,
  buildCharmConfigFromState,
  normalizeCairnSlug,
} from "@/components/cairn/CairnFormFields";

interface RaiseFormProps {
  handle?: string;
}

export function RaiseForm({ handle }: RaiseFormProps) {
  const router = useRouter();
  const [state, setState] = useState(() => createInitialCairnFormState());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizedSlug = normalizeCairnSlug(state.name);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!normalizedSlug || !state.title.trim()) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/cairns/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: normalizedSlug,
          title: state.title.trim(),
          description: state.description.trim() || undefined,
          imagery: state.imagery || undefined,
          imageAlt: state.imagery
            ? state.imageAlt.trim() || undefined
            : undefined,
          tags: state.tags.length > 0 ? state.tags : undefined,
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
        throw new Error(data.error || "Failed to raise cairn");
      }

      if (handle) {
        router.push(
          `/c/${encodeURIComponent(handle)}/${encodeURIComponent(normalizedSlug)}`
        );
      } else {
        router.push("/journal");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setLoading(false);
    }
  };

  return (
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

      <CairnFormFields
        mode="raise"
        state={state}
        onChange={setState}
        handle={handle}
        disabled={loading}
      />

      <div style={{ display: "flex", gap: "var(--space-3)" }}>
        <Button
          type="submit"
          disabled={loading || !normalizedSlug || !state.title.trim()}
        >
          {loading ? "Raising..." : "Raise this cairn"}
        </Button>
      </div>
    </form>
  );
}
