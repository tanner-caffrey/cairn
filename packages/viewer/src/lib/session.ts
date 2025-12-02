import { cookies } from "next/headers";
import { getOAuthClient } from "./oauth";
import { AtpAgent } from "@atproto/api";
import { CairnAgent } from "@cairn-garden/sdk";

export async function getSession() {
  const cookieStore = await cookies();
  const did = cookieStore.get("cairn_did")?.value;

  if (!did) {
    return null;
  }

  try {
    const session = await getOAuthClient().restore(did);
    if (!session) {
      return null;
    }

    return session;
  } catch {
    return null;
  }
}

export async function getCairnAgent() {
  const session = await getSession();
  if (!session) {
    return null;
  }

  // Create an AtpAgent with the session
  const agent = new AtpAgent({
    service: "https://bsky.social",
  });

  // Set the session on the agent
  // Note: This is a simplified version - in production you'd want to handle token refresh
  (agent as unknown as { session: unknown }).session = {
    did: session.did,
    handle: session.handle || "",
    accessJwt: "",
    refreshJwt: "",
  };

  return new CairnAgent({ agent });
}
