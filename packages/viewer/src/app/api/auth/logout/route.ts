import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getOAuthClient } from "@/lib/oauth";

export async function POST() {
  const cookieStore = await cookies();
  const did = cookieStore.get("cairn_did")?.value;
  const isMock = cookieStore.get("cairn_mock")?.value === "true";

  if (did) {
    try {
      await getOAuthClient().revoke(did);
    } catch (error) {
      console.error("Failed to revoke session:", error);
    }

    cookieStore.delete("cairn_did");
  }

  if (isMock) {
    cookieStore.delete("cairn_mock");
  }

  redirect("/");
}
