"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import styles from "./page.module.css";

export function SetDownCharmButton() {
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const handleSetDown = async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/cairns/charm/clear", {
        method: "POST",
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to set down charm");
      }

      setConfirming(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  if (!confirming) {
    return (
      <div className={styles.charmActions}>
        <Button
          type="button"
          variant="ghost"
          onClick={() => setConfirming(true)}
        >
          Set down charm
        </Button>
      </div>
    );
  }

  return (
    <div className={styles.charmConfirm}>
      <p className="meta">Archives this charm to your history.</p>
      {error && <p className={styles.errorText}>{error}</p>}
      <div className={styles.charmConfirmButtons}>
        <Button
          type="button"
          variant="secondary"
          onClick={handleSetDown}
          disabled={loading}
        >
          {loading ? "Setting down..." : "Confirm set down"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setConfirming(false);
            setError(null);
          }}
          disabled={loading}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
