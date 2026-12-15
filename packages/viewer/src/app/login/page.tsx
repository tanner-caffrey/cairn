import { Suspense } from "react";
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
  const cardStyle: React.CSSProperties = {
    padding: "var(--space-6)",
    background: "var(--color-bg-subtle)",
    border: "1px solid var(--color-bg-deep)",
  };

  return (
    <div className="page">
      <NavBar />

      <main className="page-content">
        <div
          style={{
            maxWidth: "24rem",
            margin: "0 auto",
            marginTop: "var(--space-12)",
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6)",
          }}
        >
          <section style={cardStyle}>
            <h2 style={{ marginBottom: "var(--space-4)" }}>Sign In</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <p style={{ margin: 0, color: "var(--color-text-muted)" }}>
                Enter your ATProto handle to continue.
              </p>

              <Suspense
                fallback={
                  <div style={{ color: "var(--color-text-muted)", padding: "var(--space-6)" }}>
                    Loading...
                  </div>
                }
              >
                <LoginForm mockAvailable={mockAvailable} />
              </Suspense>
            </div>
          </section>

          <section style={cardStyle}>
            <h2 style={{ fontSize: "var(--text-xl)", marginBottom: "var(--space-3)" }}>
              New to ATProto?
            </h2>
            <p style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>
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
      </main>
    </div>
  );
}
