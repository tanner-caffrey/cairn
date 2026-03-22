import Link from "next/link";
import { notFound } from "next/navigation";
import { CairnAgent } from "@cairn-garden/sdk";
import { getAgentForHandle } from "@/lib/pds";
import { NavBar } from "@/components/ui/NavBar";
import { QRDisplay } from "@/components/QRDisplay";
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
  } catch {
    return null;
  }
}

export default async function QRPage({ params }: Props) {
  const { handle, cairn: cairnName } = await params;
  const decodedHandle = decodeURIComponent(handle);
  const decodedCairnName = decodeURIComponent(cairnName);

  const cairn = await getCairn(decodedHandle, decodedCairnName);

  if (!cairn) {
    notFound();
  }

  const { value } = cairn;
  const cairnUrl = `https://cairn.garden/c/${decodedHandle}/${decodedCairnName}`;

  return (
    <div className="page">
      <NavBar right={
        <Link href={`/c/${decodedHandle}/${decodedCairnName}`} style={{ textDecoration: "none", fontSize: "var(--font-size-sm)" }}>
          &larr; Back
        </Link>
      } />

      <main className="page-content">
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-8)" }}>
          <section style={{ padding: "var(--space-4)", border: "1px solid var(--color-border)", borderRadius: "var(--radius)" }}>
            <h2 style={{ marginBottom: "var(--space-4)" }}>QR CODE: {value.title.toUpperCase()}</h2>
            <QRDisplay url={cairnUrl} title={value.title} />
          </section>

          <section style={{ padding: "var(--space-4)", border: "1px solid var(--color-border)", borderRadius: "var(--radius)" }}>
            <h2 style={{ marginBottom: "var(--space-4)" }}>How to use</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <ul style={{ margin: 0, paddingLeft: "var(--space-4)" }}>
                <li>Download and print the QR code</li>
                <li>Place near a physical cairn or memorial</li>
                <li>Visitors scan to access the digital shrine</li>
              </ul>
              <p className="meta" style={{ marginTop: "var(--space-3)" }}>
                The QR code links to your cairn page for easy scanning.
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
