import { cookies } from "next/headers";
import { getOAuthClient } from "./oauth";
import { CairnAgent } from "@cairn-garden/sdk";
import type { AtpAgent } from "@atproto/api";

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

  // OAuthSession has the API methods but different structure than AtpAgent.
  // CairnAgent checks agent.session?.did, so we need to adapt the shape.
  const agent = Object.assign(oauthSession.session, {
    session: { did: oauthSession.did },
  }) as unknown as AtpAgent;

  return new CairnAgent({ agent });
}
