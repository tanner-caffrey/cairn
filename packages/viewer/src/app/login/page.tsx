import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { NavBar } from "@/components/ui/NavBar";
import { LoginForm } from "./login-form";
import { isMockMode } from "@/lib/mock-data";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const session = await getSession();
  if (session) {
    redirect("/journal");
  }

  const mockAvailable = isMockMode();
  return (
    <div className="page">
      <NavBar />

      <main className="page-content">
        <div style={{ maxWidth: "24rem", margin: "0 auto", marginTop: "var(--space-16)" }}>
          <section style={{ padding: "var(--space-4)", border: "1px solid var(--color-border)", borderRadius: "var(--radius)" }}>
            <h2 style={{ marginBottom: "var(--space-4)" }}>Sign In</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <p style={{ color: "var(--color-muted)" }}>
                Enter your ATProto handle to continue.
              </p>

              <Suspense
                fallback={
                  <div style={{ color: "var(--color-muted)", padding: "var(--space-8)" }}>
                    Loading...
                  </div>
                }
              >
                <LoginForm mockAvailable={mockAvailable} />
              </Suspense>
            </div>
          </section>

          <div style={{ marginTop: "var(--space-8)" }}>
            <section style={{ padding: "var(--space-4)", border: "1px solid var(--color-border)", borderRadius: "var(--radius)" }}>
              <h2 style={{ marginBottom: "var(--space-4)" }}>New to ATProto?</h2>
              <p style={{ color: "var(--color-muted)" }}>
                Create an account on{" "}
                <a
                  href="https://bsky.app"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Bluesky
                </a>{" "}
                to get started.
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
