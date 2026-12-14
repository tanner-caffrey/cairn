import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getOAuthClient } from "@/lib/oauth";
import { endLoginSession } from "@/lib/session";

export async function POST() {
  const cookieStore = await cookies();
  const did = await endLoginSession();
  const isMock = cookieStore.get("cairn_mock")?.value === "true";

  if (did) {
    try {
      await getOAuthClient().revoke(did);
    } catch (error) {
      console.error("Failed to revoke session:", error);
    }
  }

  if (isMock) {
    cookieStore.delete("cairn_mock");
  }

  redirect("/");
}
