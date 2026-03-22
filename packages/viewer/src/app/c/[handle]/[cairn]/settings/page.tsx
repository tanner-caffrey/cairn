import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CairnAgent } from "@cairn-garden/sdk";
import { SettingsForm } from "./settings-form";
import { getSession } from "@/lib/session";
import { getAgentForHandle, resolveDidToHandle } from "@/lib/pds";
import { NavBar } from "@/components/ui/NavBar";
import { isMockMode, MOCK_USER } from "@/lib/mock-data";
import { getMockCairnAgent } from "@/lib/mock-agent";

interface Props {
  params: Promise<{
    handle: string;
    cairn: string;
  }>;
}

async function getCairn(handle: string, cairnName: string) {
  if (isMockMode() && (handle === MOCK_USER.handle || handle === MOCK_USER.did)) {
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

  // Redirect DID to handle
  if (decodedHandle.startsWith("did:")) {
    const resolvedHandle = await resolveDidToHandle(decodedHandle);
    if (resolvedHandle) {
      redirect(`/c/${encodeURIComponent(resolvedHandle)}/${encodeURIComponent(decodedCairnName)}/settings`);
    }
  }

  const [cairn, session] = await Promise.all([
    getCairn(decodedHandle, decodedCairnName),
    getSession(),
  ]);

  if (!cairn) {
    notFound();
  }

  // Must be logged in
  if (!session) {
    redirect("/login");
  }

  // Must be the creator
  const creatorDid = cairn.uri.split("/")[2];
  if (session.did !== creatorDid) {
    redirect(`/c/${decodedHandle}/${decodedCairnName}`);
  }

  return (
    <div className="page">
      <NavBar right={
        <Link
          href={`/c/${decodedHandle}/${decodedCairnName}`}
          style={{ textDecoration: "none", fontSize: "var(--font-size-sm)" }}
        >
          View Cairn →
        </Link>
      } />

      <main className="page-content">
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-8)" }}>
          <section style={{ padding: "var(--space-4)", border: "1px solid var(--color-border)", borderRadius: "var(--radius)" }}>
            <h2 style={{ marginBottom: "var(--space-4)" }}>Cairn Settings</h2>
            <SettingsForm
              cairnUri={cairn.uri}
              cairn={cairn.value}
              handle={decodedHandle}
            />
          </section>
        </div>
      </main>
    </div>
  );
}
