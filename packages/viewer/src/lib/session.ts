import { cookies } from "next/headers";
import { getOAuthClient } from "./oauth";
import { CairnAgent } from "@cairn-garden/sdk";
import { Agent } from "@atproto/api";
import { isMockMode, MOCK_USER } from "./mock-data";
import { getMockCairnAgent, MockCairnAgent } from "./mock-agent";

export interface MockSession {
  did: string;
  handle: string;
  isMock: true;
}

export async function getSession() {
  if (isMockMode()) {
    const cookieStore = await cookies();
    const mockEnabled = cookieStore.get("cairn_mock")?.value === "true";
    if (mockEnabled) {
      return {
        did: MOCK_USER.did,
        handle: MOCK_USER.handle,
        isMock: true as const,
      };
    }
  }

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

export async function getCairnAgent(): Promise<CairnAgent | MockCairnAgent | null> {
  if (isMockMode()) {
    const cookieStore = await cookies();
    const mockEnabled = cookieStore.get("cairn_mock")?.value === "true";
    if (mockEnabled) {
      return getMockCairnAgent();
    }
  }

  const oauthSession = await getSession();
  if (!oauthSession || "isMock" in oauthSession) {
    if (isMockMode()) {
      const cookieStore = await cookies();
      const mockEnabled = cookieStore.get("cairn_mock")?.value === "true";
      if (mockEnabled) {
        return getMockCairnAgent();
      }
    }
    return null;
  }

  // Create Agent from @atproto/api using the OAuthSession
  const agent = new Agent(oauthSession.session);

  return new CairnAgent({ agent });
}
