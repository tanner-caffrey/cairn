import { cookies } from "next/headers";
import { getOAuthClient } from "./oauth";
import { CairnAgent } from "@cairn-garden/sdk";
import { Agent, type AtpAgent } from "@atproto/api";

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
  const oauthSession = await getSession();
  if (!oauthSession) {
    return null;
  }

  // Create Agent from @atproto/api using the OAuthSession
  // Cast to AtpAgent since CairnAgent expects that type (Agent is the base class)
  const agent = new Agent(oauthSession.session) as unknown as AtpAgent;

  return new CairnAgent({ agent });
}
