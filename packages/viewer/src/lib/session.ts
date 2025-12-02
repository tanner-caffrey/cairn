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
  const session = await getSession();
  if (!session) {
    return null;
  }

  // The OAuth session itself implements the AtpAgent interface
  // and can be used directly for authenticated requests
  const agent = session.session as unknown as AtpAgent;

  return new CairnAgent({ agent });
}
