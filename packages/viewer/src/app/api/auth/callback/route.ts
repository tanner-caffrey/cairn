import { redirect } from "next/navigation";
import { NextRequest } from "next/server";
import { getOAuthClient } from "@/lib/oauth";
import { isDidAllowed } from "@/lib/allowlist";
import { startLoginSession } from "@/lib/session";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;

  try {
    const session = await getOAuthClient().callback(params);

    // Check if user is on the allowlist
    const allowed = await isDidAllowed(session.did);
    if (!allowed) {
      console.log("User not on allowlist:", session.did);
      redirect("/login?error=not_allowed");
    }

    await startLoginSession(session.did);

    redirect("/dashboard");
  } catch (error: unknown) {
    // Rethrow Next.js redirects
    const digest = error instanceof Error && "digest" in error ? (error as { digest: string }).digest : "";
    if (digest.startsWith("NEXT_REDIRECT")) {
      throw error;
    }
    console.error("OAuth callback error:", error);
    redirect("/login?error=auth_failed");
  }
}
