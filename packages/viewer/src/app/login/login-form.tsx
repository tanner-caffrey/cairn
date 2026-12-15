"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

interface Props {
  mockAvailable?: boolean;
}

export function LoginForm({ mockAvailable }: Props) {
  const [handle, setHandle] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const authError = searchParams.get("error");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handle }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Login failed");
      }

      router.push(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
      setLoading(false);
    }
  };

  const handleMockLogin = async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/mock", { method: "POST" });

      if (!res.ok) {
        throw new Error("Mock login failed");
      }

      router.push("/journal");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mock login failed");
      setLoading(false);
    }
  };

  const getErrorMessage = () => {
    if (error) return error;
    if (authError === "not_allowed") {
      return "Access restricted. Cairn is currently invite-only.";
    }
    if (authError) {
      return "Authentication failed. Please try again.";
    }
    return null;
  };

  const errorMessage = getErrorMessage();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
      {errorMessage && (
        <div
          style={{
            padding: "var(--space-3)",
            border: "1px solid var(--color-error)",
            color: "var(--color-error)",
          }}
        >
          {errorMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <Input
          label="Your handle"
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
          placeholder="alice.bsky.social"
          required
          disabled={loading}
          autoFocus
          autoComplete="username"
        />

        <Button type="submit" disabled={loading || !handle}>
          {loading ? "Redirecting..." : "Continue"}
        </Button>
      </form>

      {mockAvailable && (
        <div
          style={{
            marginTop: "var(--space-4)",
            paddingTop: "var(--space-4)",
            borderTop: "1px solid var(--color-bg-deep)",
          }}
        >
          <Button
            variant="secondary"
            onClick={handleMockLogin}
            disabled={loading}
            style={{ width: "100%" }}
          >
            Use mock account (dev only)
          </Button>
          <p className="meta" style={{ marginTop: "var(--space-2)", textAlign: "center" }}>
            pilgrim.test with sample cairns
          </p>
        </div>
      )}
    </div>
  );
}
