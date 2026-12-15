import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getOAuthClient } from "@/lib/oauth";
import { endLoginSession } from "@/lib/session";
import { isMockMode } from "@/lib/mock-data";

export async function POST() {
  const cookieStore = await cookies();
  const did = await endLoginSession();
  const isMockCookie = cookieStore.get("cairn_mock")?.value === "true";

  if (did && !isMockMode()) {
    try {
      await getOAuthClient().revoke(did);
    } catch (error) {
      console.error("Failed to revoke session:", error);
    }
  }

  if (isMockCookie) {
    cookieStore.delete("cairn_mock");
  }

  redirect("/");
}
