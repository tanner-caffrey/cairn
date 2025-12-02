"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { BlessingConfig } from "@cairn-garden/sdk";

interface Props {
  cairnUri: string;
  cairnType: string;
  blessing?: BlessingConfig;
}

export function InteractionForm({ cairnUri, cairnType, blessing }: Props) {
  const [content, setContent] = useState("");
  const [acceptBlessing, setAcceptBlessing] = useState(true);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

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
      <div className="p-6 bg-green-50 rounded-lg border border-green-200 text-center space-y-4">
        <div className="text-4xl">{blessing?.symbol || "✨"}</div>
        <div>
          <p className="font-medium text-green-800">
            Your interaction has been recorded
          </p>
          {blessing?.enabled && acceptBlessing && (
            <p className="text-sm text-green-700 mt-2">
              You received a blessing: {blessing.text}
            </p>
          )}
        </div>
        <button
          onClick={() => setSuccess(false)}
          className="text-sm text-green-700 hover:text-green-800 underline"
        >
          Interact again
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

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
          {error}
        </div>
      )}

      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder={getPlaceholder()}
        rows={4}
        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent resize-none"
        disabled={loading}
      />

      {blessing?.enabled && (
        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={acceptBlessing}
            onChange={(e) => setAcceptBlessing(e.target.checked)}
            className="w-4 h-4"
            disabled={loading}
          />
          <span className="text-sm text-gray-600">
            Accept blessing: {blessing.symbol} {blessing.text}
          </span>
        </label>
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full px-4 py-3 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? "Submitting..." : "Submit"}
      </button>

      <p className="text-xs text-gray-500 text-center">
        You must be signed in to interact with cairns.
      </p>
    </form>
  );
}
