import Link from "next/link";
import { notFound } from "next/navigation";
import { CairnAgent } from "@cairn-garden/sdk";
import { getAgentForHandle } from "@/lib/pds";
import { NavBar } from "@/components/ui/NavBar";
import { QRDisplay } from "@/components/QRDisplay";
import { isMockMode, resolveMockHandleToDid } from "@/lib/mock-data";
import { getMockCairnAgent } from "@/lib/mock-agent";
import { getOrCreateShortCodeForCairn } from "@/lib/short-codes";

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
  const creatorDid = cairn.uri.split("/")[2];
  const cairnSlug = value.name || decodedCairnName;

  let shortCode: string | null = null;
  try {
    shortCode = await getOrCreateShortCodeForCairn({
      cairnUri: cairn.uri,
      creatorDid,
      creatorHandle: decodedHandle,
      cairnName: cairnSlug,
    });
  } catch (error) {
    console.error("Failed to fetch or create short code:", error);
  }

  const shortUrl = shortCode ? `https://cairn.garden/c/${shortCode}` : undefined;
  const permanentUrl = `https://cairn.garden/c/${creatorDid}/${encodeURIComponent(cairnSlug)}`;

  const cardStyle: React.CSSProperties = {
    padding: "var(--space-6)",
    background: "var(--color-bg-subtle)",
    border: "1px solid var(--color-bg-deep)",
  };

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
            &larr; Back to cairn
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
            paddingBottom: "var(--space-8)",
          }}
        >
          <header style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
            <span className="meta">SHARE · QR &amp; NFC</span>
            <h1>{value.title}</h1>
          </header>

          <section style={cardStyle}>
            <QRDisplay
              shortUrl={shortUrl}
              permanentUrl={permanentUrl}
              title={value.title}
            />
          </section>

          <section style={cardStyle}>
            <h2 style={{ fontSize: "var(--text-xl)", marginBottom: "var(--space-3)" }}>
              Write to an NFC tag
            </h2>
            <p
              style={{
                margin: "0 0 var(--space-3) 0",
                color: "var(--color-text-muted)",
                fontSize: "var(--text-sm)",
              }}
            >
              Pair this cairn with a physical stone, plaque, or landmark using any standard
              NFC tag (NTAG213, NTAG215, or NTAG216):
            </p>
            <ol
              style={{
                margin: 0,
                paddingLeft: "var(--space-6)",
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-2)",
                fontSize: "var(--text-sm)",
                color: "var(--color-text)",
              }}
            >
              <li>
                Copy the <strong>Compact short link</strong> above (best for smaller tags)
                or the <strong>Permanent DID link</strong>.
              </li>
              <li>
                Open an NFC writer app (such as NFC Tools on iOS or Android) and choose{" "}
                <strong>Write &rarr; Add a record &rarr; URL / URI</strong>.
              </li>
              <li>
                Paste the link to encode it as a standard <strong>NDEF URI record</strong>{" "}
                (no custom app needed to scan), then hold your phone to the tag.
              </li>
              <li>
                Optional: lock the tag to read-only if placing it outdoors in a shared space.
              </li>
            </ol>
          </section>

          <section style={cardStyle}>
            <h2 style={{ fontSize: "var(--text-xl)", marginBottom: "var(--space-3)" }}>
              Printing a QR code
            </h2>
            <ul
              style={{
                margin: 0,
                paddingLeft: "var(--space-6)",
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-2)",
                fontSize: "var(--text-sm)",
                color: "var(--color-text-muted)",
              }}
            >
              <li>
                Download <strong>SVG</strong> for crisp engraving, stickers, or signage at any
                scale, or <strong>Print PNG</strong> for quick printing.
              </li>
              <li>
                Both links remain valid even if your ATProto handle changes later.
              </li>
            </ul>
          </section>
        </div>
      </main>
    </div>
  );
}
