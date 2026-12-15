import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CairnAgent } from "@cairn-garden/sdk";
import { SettingsForm } from "./settings-form";
import { getSession } from "@/lib/session";
import { getAgentForHandle, resolveDidToHandle } from "@/lib/pds";
import { NavBar } from "@/components/ui/NavBar";
import { isMockMode, resolveMockHandleToDid } from "@/lib/mock-data";
import { getMockCairnAgent } from "@/lib/mock-agent";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{
    handle: string;
    cairn: string;
  }>;
}

async function getCairn(handle: string, cairnName: string) {
  if (isMockMode() && resolveMockHandleToDid(handle)) {
    const mockAgent = getMockCairnAgent();
    return mockAgent.getCairn(handle, cairnName);
  }

  const agent = await getAgentForHandle(handle);
  if (!agent) {
    return null;
  }

  const cairnAgent = new CairnAgent({ agent });

  try {
    return await cairnAgent.getCairn(handle, cairnName);
  } catch (error) {
    console.error("Failed to fetch cairn:", error);
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle, cairn: cairnName } = await params;
  const decodedHandle = decodeURIComponent(handle);
  const decodedCairnName = decodeURIComponent(cairnName);

  const cairn = await getCairn(decodedHandle, decodedCairnName);

  if (!cairn) {
    return {
      title: "Cairn Not Found",
    };
  }

  return {
    title: `Settings - ${cairn.value.title} | Cairn`,
    description: `Configure settings for ${cairn.value.title}`,
  };
}

export default async function CairnSettingsPage({ params }: Props) {
  const { handle, cairn: cairnName } = await params;
  const decodedHandle = decodeURIComponent(handle);
  const decodedCairnName = decodeURIComponent(cairnName);

  // Redirect DID to verified handle when available
  if (decodedHandle.startsWith("did:")) {
    const resolvedHandle = await resolveDidToHandle(decodedHandle);
    if (resolvedHandle) {
      redirect(
        `/c/${encodeURIComponent(resolvedHandle)}/${encodeURIComponent(decodedCairnName)}/settings`
      );
    }
  }

  const [cairn, session] = await Promise.all([
    getCairn(decodedHandle, decodedCairnName),
    getSession(),
  ]);

  if (!cairn) {
    notFound();
  }

  if (!session) {
    redirect("/login");
  }

  const creatorDid = cairn.uri.split("/")[2];
  if (session.did !== creatorDid) {
    redirect(
      `/c/${encodeURIComponent(decodedHandle)}/${encodeURIComponent(decodedCairnName)}`
    );
  }

  return (
    <div className="page">
      <NavBar
        right={
          <Link
            href={`/c/${encodeURIComponent(decodedHandle)}/${encodeURIComponent(decodedCairnName)}`}
            style={{
              textDecoration: "none",
              fontFamily: "var(--font-mono)",
              fontSize: "var(--text-sm)",
            }}
          >
            View Cairn &rarr;
          </Link>
        }
      />

      <main className="page-content">
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6)",
            paddingTop: "var(--space-4)",
            paddingBottom: "var(--space-12)",
          }}
        >
          <header style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
            <span className="meta">SETTINGS</span>
            <h1 style={{ fontSize: "var(--text-2xl)" }}>{cairn.value.title}</h1>
          </header>

          <SettingsForm
            cairnUri={cairn.uri}
            cairn={cairn.value}
            handle={decodedHandle}
          />
        </div>
      </main>
    </div>
  );
}
