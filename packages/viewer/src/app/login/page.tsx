import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionBar, Card } from "@/components/srcl";
import { LoginForm } from "./login-form";
import { isMockMode } from "@/lib/mock-data";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const session = await getSession();
  if (session) {
    redirect("/dashboard");
  }

  const mockAvailable = isMockMode();
  return (
    <div className="page">
      <ActionBar
        left={
          <Link href="/" style={{ textDecoration: "none" }}>
            Cairn
          </Link>
        }
      />

      <main className="page-content">
        <div style={{ maxWidth: "24rem", margin: "0 auto", marginTop: "var(--space-16)" }}>
          <Card title="Sign In">
            <div className="stack">
              <p className="text-muted">
                Enter your ATProto handle to continue.
              </p>

              <Suspense
                fallback={
                  <div className="text-muted" style={{ padding: "var(--space-8)" }}>
                    Loading...
                  </div>
                }
              >
                <LoginForm mockAvailable={mockAvailable} />
              </Suspense>
            </div>
          </Card>

          <div style={{ marginTop: "var(--space-8)" }}>
            <Card title="New to ATProto?">
              <p className="text-muted">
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
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
