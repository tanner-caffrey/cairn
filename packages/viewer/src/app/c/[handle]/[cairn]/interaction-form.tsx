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
      <div className="p-8 bg-gradient-to-br from-emerald-50 to-green-50 rounded-2xl border border-emerald-100 text-center space-y-4">
        <div className="text-5xl">{blessing?.symbol || "✨"}</div>
        <div>
          <p className="font-medium text-emerald-900">
            Your mark has been left
          </p>
          {blessing?.enabled && acceptBlessing && (
            <p className="text-sm text-emerald-700/80 mt-2">
              You carry the blessing: {blessing.text}
            </p>
          )}
        </div>
        <button
          onClick={() => setSuccess(false)}
          className="text-sm text-emerald-600 hover:text-emerald-700 font-medium"
        >
          Leave another mark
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
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div className="p-4 bg-red-50 border border-red-100 rounded-xl text-red-600 text-sm">
          {error}
        </div>
      )}

      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder={getPlaceholder()}
        rows={4}
        className="w-full px-4 py-3.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent resize-none placeholder:text-gray-400 transition-shadow"
        disabled={loading}
      />

      {blessing?.enabled && (
        <label className="flex items-center gap-3 cursor-pointer p-4 bg-amber-50/50 rounded-xl border border-amber-100">
          <input
            type="checkbox"
            checked={acceptBlessing}
            onChange={(e) => setAcceptBlessing(e.target.checked)}
            className="w-4 h-4 rounded"
            disabled={loading}
          />
          <span className="text-sm text-amber-800">
            Accept blessing: {blessing.symbol} {blessing.text}
          </span>
        </label>
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full px-4 py-3.5 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-all disabled:opacity-50 disabled:cursor-not-allowed font-medium"
      >
        {loading ? (
          <span className="flex items-center justify-center gap-2">
            <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            Leaving mark...
          </span>
        ) : (
          "Leave your mark"
        )}
      </button>

      <p className="text-xs text-gray-400 text-center">
        Sign in to leave your mark on this cairn
      </p>
    </form>
  );
}
