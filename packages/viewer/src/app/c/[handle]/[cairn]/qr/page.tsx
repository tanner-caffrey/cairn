import Link from "next/link";
import { notFound } from "next/navigation";
import { CairnAgent } from "@cairn-garden/sdk";
import { getAgentForHandle } from "@/lib/pds";
import { ActionBar, Card } from "@/components/srcl";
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
  const cairnUrl = value.shortCode
    ? `https://cairn.garden/c/${value.shortCode}`
    : `https://cairn.garden/c/${decodedHandle}/${decodedCairnName}`;

  return (
    <div className="page">
      <ActionBar
        left={
          <Link href={`/c/${decodedHandle}/${decodedCairnName}`} style={{ textDecoration: "none" }}>
            &larr; Back
          </Link>
        }
      />

      <main className="page-content">
        <div className="stack" style={{ gap: "var(--space-8)" }}>
          <Card title={`QR CODE: ${value.title.toUpperCase()}`}>
            <QRDisplay url={cairnUrl} title={value.title} />
          </Card>

          <Card title="How to use" mode="left">
            <div className="stack">
              <ul style={{ margin: 0, paddingLeft: "var(--space-4)" }}>
                <li>Download and print the QR code</li>
                <li>Place near a physical cairn or memorial</li>
                <li>Visitors scan to access the digital shrine</li>
              </ul>
              <p className="text-xs text-muted" style={{ marginTop: "var(--space-3)" }}>
                The QR code links to {value.shortCode ? "your short URL" : "your cairn page"} for easy scanning.
              </p>
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
