"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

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
    <form onSubmit={handleSubmit} className="space-y-8">
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
          {error}
        </div>
      )}

      <section className="space-y-4">
        <h2 className="text-lg font-medium">Basic Info</h2>

        <div>
          <label htmlFor="title" className="block text-sm font-medium mb-2">
            Title
          </label>
          <input
            id="title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Forest Shrine"
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
            required
            disabled={loading}
          />
        </div>

        <div>
          <label htmlFor="name" className="block text-sm font-medium mb-2">
            URL Name
          </label>
          <div className="flex items-center gap-2">
            <span className="text-gray-500">cairn.garden/c/@you/</span>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
              placeholder="forest-shrine"
              className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
              required
              disabled={loading}
              pattern="[a-z0-9-]+"
            />
          </div>
        </div>

        <div>
          <label htmlFor="description" className="block text-sm font-medium mb-2">
            Description (optional)
          </label>
          <textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="A quiet place in the digital woods..."
            rows={3}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent resize-none"
            disabled={loading}
          />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-medium">Type</h2>
        <div className="grid grid-cols-2 gap-3">
          {CAIRN_TYPES.map((t) => (
            <label
              key={t.value}
              className={`flex items-start gap-3 p-4 border rounded-lg cursor-pointer transition-colors ${
                type === t.value
                  ? "border-black bg-gray-50"
                  : "border-gray-200 hover:border-gray-300"
              }`}
            >
              <input
                type="radio"
                name="type"
                value={t.value}
                checked={type === t.value}
                onChange={(e) => setType(e.target.value)}
                className="sr-only"
                disabled={loading}
              />
              <span className="text-2xl">{t.symbol}</span>
              <div>
                <div className="font-medium">{t.label}</div>
                <div className="text-sm text-gray-500">{t.description}</div>
              </div>
            </label>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-medium">Blessing</h2>
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={blessingEnabled}
            onChange={(e) => setBlessingEnabled(e.target.checked)}
            className="w-4 h-4"
            disabled={loading}
          />
          <span>Grant blessings to visitors</span>
        </label>

        {blessingEnabled && (
          <div>
            <label htmlFor="blessingText" className="block text-sm font-medium mb-2">
              Blessing text
            </label>
            <input
              id="blessingText"
              type="text"
              value={blessingText}
              onChange={(e) => setBlessingText(e.target.value)}
              placeholder={`May ${selectedType?.label.toLowerCase()} guide you`}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
              disabled={loading}
            />
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-medium">Visitor Tracking</h2>
        <div className="space-y-2">
          {TRACKING_PRESETS.map((preset) => (
            <label
              key={preset.value}
              className={`flex items-center gap-3 p-3 border rounded-lg cursor-pointer transition-colors ${
                trackingPreset === preset.value
                  ? "border-black bg-gray-50"
                  : "border-gray-200 hover:border-gray-300"
              }`}
            >
              <input
                type="radio"
                name="tracking"
                value={preset.value}
                checked={trackingPreset === preset.value}
                onChange={(e) => setTrackingPreset(e.target.value)}
                className="w-4 h-4"
                disabled={loading}
              />
              <div>
                <div className="font-medium">{preset.label}</div>
                <div className="text-sm text-gray-500">{preset.description}</div>
              </div>
            </label>
          ))}
        </div>

        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={showVisitorCount}
            onChange={(e) => setShowVisitorCount(e.target.checked)}
            className="w-4 h-4"
            disabled={loading}
          />
          <span>Show visitor count publicly</span>
        </label>
      </section>

      <button
        type="submit"
        disabled={loading || !name || !title}
        className="w-full px-4 py-3 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? "Creating..." : "Create Cairn"}
      </button>
    </form>
  );
}
