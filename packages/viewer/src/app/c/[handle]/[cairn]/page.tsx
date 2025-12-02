import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CairnAgent, type VisitorRecord } from "@cairn-garden/sdk";
import { InteractionForm } from "./interaction-form";
import { getSession, getCairnAgent } from "@/lib/session";
import { getAgentForHandle, resolveDidToHandle } from "@/lib/pds";

interface Props {
  params: Promise<{
    handle: string;
    cairn: string;
  }>;
}

async function getCairn(handle: string, cairnName: string) {
  // Resolve handle to their PDS and query directly
  const agent = await getAgentForHandle(handle);
  if (!agent) {
    console.error("Failed to resolve PDS for:", handle);
    return null;
  }

  const cairnAgent = new CairnAgent({ agent });

  try {
    const cairn = await cairnAgent.getCairn(handle, cairnName);
    return cairn;
  } catch (error) {
    console.error("Failed to fetch cairn:", error);
    return null;
  }
}

async function getVisitors(cairnUri: string): Promise<VisitorRecord[]> {
  const cairnAgent = await getCairnAgent();
  if (!cairnAgent) return [];

  try {
    const result = await cairnAgent.getVisitors(cairnUri);
    return result.records;
  } catch (error) {
    console.error("Failed to fetch visitors:", error);
    return [];
  }
}

export default async function CairnPage({ params }: Props) {
  const { handle, cairn: cairnName } = await params;
  const decodedHandle = decodeURIComponent(handle);
  const decodedCairnName = decodeURIComponent(cairnName);

  // Redirect DID URLs to handle URLs for cleaner links
  if (decodedHandle.startsWith("did:")) {
    const resolvedHandle = await resolveDidToHandle(decodedHandle);
    if (resolvedHandle) {
      redirect(`/c/${encodeURIComponent(resolvedHandle)}/${encodeURIComponent(decodedCairnName)}`);
    }
  }

  const [cairn, session] = await Promise.all([
    getCairn(decodedHandle, decodedCairnName),
    getSession(),
  ]);

  const isCreator = session?.did === cairn?.uri.split("/")[2];

  // Fetch visitors only if creator is viewing
  const visitors = isCreator && cairn ? await getVisitors(cairn.uri) : [];

  if (!cairn) {
    notFound();
  }

  const { value } = cairn;

  const CAIRN_SYMBOLS: Record<string, string> = {
    prayer: "🙏",
    memorial: "🕯️",
    offering: "🌿",
    witness: "👁️",
  };

  return (
    <main className="min-h-screen">
      <header className="p-6">
        <Link href={session ? "/dashboard" : "/"} className="text-xl font-light tracking-tight hover:opacity-70 transition-opacity">
          Cairn
        </Link>
      </header>

      <div className="max-w-2xl mx-auto px-6 py-8 space-y-10">
        <article className="space-y-8">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="text-5xl">{CAIRN_SYMBOLS[value.type] || "🪨"}</span>
              <div>
                <span className="text-xs text-gray-400 uppercase tracking-wider font-medium">
                  {value.type}
                </span>
                <h1 className="text-3xl sm:text-4xl font-light tracking-tight">{value.title}</h1>
              </div>
            </div>
            <p className="text-gray-400 text-sm">by {decodedHandle}</p>
          </div>

          {value.description && (
            <p className="text-lg text-gray-600 leading-relaxed">
              {value.description}
            </p>
          )}

          {value.blessing?.enabled && (
            <div className="p-6 bg-gradient-to-br from-amber-50 to-orange-50 rounded-2xl border border-amber-100">
              <div className="flex items-start gap-4">
                <span className="text-4xl">{value.blessing.symbol || "✨"}</span>
                <div>
                  <p className="font-medium text-amber-900">Blessing available</p>
                  <p className="text-sm text-amber-700/80 mt-1">
                    {value.blessing.text}
                  </p>
                </div>
              </div>
            </div>
          )}
        </article>

        <section className="space-y-4">
          <h2 className="text-lg font-medium text-gray-900">Leave your mark</h2>
          <InteractionForm
            cairnUri={cairn.uri}
            cairnType={value.type}
            blessing={value.blessing}
          />
        </section>

        {isCreator && (
          <section className="space-y-4 pt-8 border-t border-gray-100">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-medium text-gray-900">Visitors</h2>
              <span className="text-xs text-gray-400 uppercase tracking-wide">Creator only</span>
            </div>
            {visitors.length > 0 ? (
              <ul className="space-y-3">
                {visitors.map((visitor) => (
                  <li
                    key={visitor.uri}
                    className="p-4 bg-gray-50 rounded-xl border border-gray-100"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-gray-900">
                        {visitor.value.visitor?.handle || visitor.value.visitor?.did || "Anonymous"}
                      </span>
                      <span className="text-xs text-gray-400">
                        {new Date(visitor.value.visitedAt).toLocaleDateString()}
                      </span>
                    </div>
                    {visitor.value.contentPreview && (
                      <p className="text-sm text-gray-500 mt-1">{visitor.value.contentPreview}</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-8 bg-gray-50 rounded-2xl border border-gray-100 text-center">
                <p className="text-gray-400">
                  No visitors yet. Visitor tracking requires an indexer to aggregate interactions from across the network.
                </p>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
