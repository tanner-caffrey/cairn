import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CairnAgent, getBlobUrl, getCidFromBlobRef } from "@cairn-garden/sdk";
import { VisitFlow } from "./visit-flow";
import { getSession, getCairnAgent } from "@/lib/session";
import { getAgentForHandle, resolveDidToHandle } from "@/lib/pds";
import { getThemeStyles } from "@/lib/themes";
import { NavBar } from "@/components/ui/NavBar";
import { Tag } from "@/components/ui/Tag";
import { Button } from "@/components/ui/Button";
import { isMockMode, MOCK_USER } from "@/lib/mock-data";
import { getMockCairnAgent } from "@/lib/mock-agent";
import styles from "./page.module.css";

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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle, cairn: cairnName } = await params;
  const decodedHandle = decodeURIComponent(handle);
  const decodedCairnName = decodeURIComponent(cairnName);

  const cairn = await getCairn(decodedHandle, decodedCairnName);

  if (!cairn) {
    return {
      title: "Cairn Not Found",
      description: "This cairn does not exist.",
    };
  }

  const { value } = cairn;
  const creatorDid = cairn.uri.split("/")[2];

  const imageCid = value.imagery ? getCidFromBlobRef(value.imagery) : undefined;
  const imageUrl = imageCid
    ? getBlobUrl(creatorDid, imageCid, { useProxy: true })
    : `/api/og?title=${encodeURIComponent(value.title)}&creator=${encodeURIComponent(decodedHandle)}`;

  const title = value.title;
  const description = value.description
    ? value.description.slice(0, 200)
    : `A cairn by @${decodedHandle}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `https://cairn.garden/c/${decodedHandle}/${decodedCairnName}`,
      siteName: "Cairn",
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: value.imageAlt || value.title,
        },
      ],
      locale: "en_US",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
}

export default async function CairnPage({ params }: Props) {
  const { handle, cairn: cairnName } = await params;
  const decodedHandle = decodeURIComponent(handle);
  const decodedCairnName = decodeURIComponent(cairnName);

  if (decodedHandle.startsWith("did:")) {
    const resolvedHandle = await resolveDidToHandle(decodedHandle);
    if (resolvedHandle) {
      redirect(
        `/c/${encodeURIComponent(resolvedHandle)}/${encodeURIComponent(decodedCairnName)}`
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

  const { value } = cairn;
  const creatorDid = cairn.uri.split("/")[2];
  const isCreator = session?.did === creatorDid;
  const themeStyles = getThemeStyles(value.theme);

  return (
    <div className="page cairn-themed" style={themeStyles}>
      <NavBar
        right={
          isCreator ? (
            <Link href={`/c/${decodedHandle}/${decodedCairnName}/settings`}>
              <Button variant="ghost">Settings</Button>
            </Link>
          ) : undefined
        }
      />

      <main className="page-content">
        <article className={styles.cairn}>
          {/* Header */}
          <header className={styles.header}>
            <h1 className={styles.title}>{value.title}</h1>
            <p className={styles.creator}>by @{decodedHandle}</p>
          </header>

          {/* Imagery */}
          {value.imagery && getCidFromBlobRef(value.imagery) && (
            <div className={styles.imagery}>
              <img
                src={getBlobUrl(
                  creatorDid,
                  getCidFromBlobRef(value.imagery)!,
                  { useProxy: true }
                )}
                alt={value.imageAlt || value.title}
                className={styles.image}
              />
            </div>
          )}

          {/* Description */}
          {value.description && (
            <p className={styles.description}>{value.description}</p>
          )}

          {/* Tags */}
          {value.tags && value.tags.length > 0 && (
            <div className={styles.tags}>
              {value.tags.map((tag) => (
                <Tag key={tag}>{tag}</Tag>
              ))}
            </div>
          )}

          {/* Location */}
          {value.location?.label && (
            <p className={styles.location}>{value.location.label}</p>
          )}

          {/* Blessing info */}
          {value.blessingConfig?.enabled && (
            <div className={styles.blessingInfo}>
              <span className={styles.blessingSymbol}>
                {value.blessingConfig.symbol || "✦"}
              </span>
              <div>
                <p className={styles.blessingLabel}>Blessing available</p>
                <p className={styles.blessingText}>
                  {value.blessingConfig.text}
                </p>
              </div>
            </div>
          )}

          {/* Visit/Token interaction flow */}
          <div className={styles.interactionArea}>
            <VisitFlow
              cairnUri={cairn.uri}
              blessingConfig={value.blessingConfig}
              tokenConfig={value.tokenConfig}
              isLoggedIn={!!session}
            />
          </div>

          {/* Creator links */}
          {isCreator && (
            <div className={styles.creatorLinks}>
              <Link href={`/c/${decodedHandle}/${decodedCairnName}/qr`}>
                <Button variant="secondary">QR Code</Button>
              </Link>
              <Link href={`/c/${decodedHandle}/${decodedCairnName}/settings`}>
                <Button variant="secondary">Settings</Button>
              </Link>
            </div>
          )}
        </article>
      </main>
    </div>
  );
}
