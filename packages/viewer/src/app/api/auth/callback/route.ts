import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextRequest } from "next/server";
import { getOAuthClient } from "@/lib/oauth";
import { isDidAllowed } from "@/lib/allowlist";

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

    // Store session DID in cookie
    const cookieStore = await cookies();
    cookieStore.set("cairn_did", session.did, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30, // 30 days
      path: "/",
    });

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
