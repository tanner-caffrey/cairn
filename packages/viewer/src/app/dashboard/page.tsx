import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession, getCairnAgent } from "@/lib/session";

const CAIRN_SYMBOLS: Record<string, string> = {
  prayer: "🙏",
  memorial: "🕯️",
  offering: "🌿",
  witness: "👁️",
};

export default async function DashboardPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  const cairnAgent = await getCairnAgent();

  // Fetch user data in parallel
  const [blessing, history, cairns, interactions] = await Promise.all([
    cairnAgent?.getBlessing().catch(() => null) ?? null,
    cairnAgent?.getBlessingHistory({ limit: 5 }).catch(() => ({ records: [] })) ?? { records: [] },
    cairnAgent?.listCairns(session.did, { limit: 10 }).catch(() => ({ records: [] })) ?? { records: [] },
    cairnAgent?.getInteractions({ limit: 5 }).catch(() => ({ records: [] })) ?? { records: [] },
  ]);

  return (
    <main className="min-h-screen p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <header className="flex items-center justify-between">
          <Link href="/" className="text-2xl font-light tracking-tight">
            Cairn
          </Link>
          <div className="flex items-center gap-4">
            <span className="text-gray-600 text-sm truncate max-w-[200px]">{session.did}</span>
            <form action="/api/auth/logout" method="POST">
              <button
                type="submit"
                className="text-sm text-gray-500 hover:text-gray-700"
              >
                Sign out
              </button>
            </form>
          </div>
        </header>

        <section className="space-y-4">
          <h2 className="text-xl font-medium">Your Blessing</h2>
          {blessing ? (
            <div className="p-6 bg-amber-50 rounded-lg border border-amber-200">
              <div className="flex items-center gap-3">
                <span className="text-3xl">{blessing.value.content?.symbol || "✨"}</span>
                <div>
                  <p className="font-medium">{blessing.value.content?.text || "A blessing"}</p>
                  <p className="text-sm text-gray-600">
                    Received {new Date(blessing.value.receivedAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-6 bg-gray-50 rounded-lg border border-gray-200">
              <p className="text-gray-500 text-center">
                No blessing yet. Visit a cairn to receive one.
              </p>
            </div>
          )}
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-medium">Blessing History</h2>
            <span className="text-sm text-gray-500">Past blessings you&apos;ve carried</span>
          </div>
          {history.records.length > 0 ? (
            <div className="space-y-2">
              {history.records.map((record) => (
                <div key={record.uri} className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">{record.value.content?.symbol || "✨"}</span>
                    <div>
                      <p className="text-sm">{record.value.content?.text || "A blessing"}</p>
                      <p className="text-xs text-gray-500">
                        {new Date(record.value.receivedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 bg-gray-50 rounded-lg border border-gray-200">
              <p className="text-gray-500 text-center">
                Your blessing history will appear here as you visit cairns.
              </p>
            </div>
          )}
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-medium">Your Cairns</h2>
            <Link
              href="/cairns/new"
              className="px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors text-sm"
            >
              Create cairn
            </Link>
          </div>
          {cairns.records.length > 0 ? (
            <div className="grid gap-4">
              {cairns.records.map((record) => (
                <Link
                  key={record.uri}
                  href={`/c/${session.did}/${record.value.name}`}
                  className="block p-4 bg-gray-50 rounded-lg border border-gray-200 hover:border-gray-300 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{CAIRN_SYMBOLS[record.value.type] || "🪨"}</span>
                    <div>
                      <p className="font-medium">{record.value.title}</p>
                      <p className="text-sm text-gray-500">{record.value.type} · {record.value.name}</p>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="p-6 bg-gray-50 rounded-lg border border-gray-200">
              <p className="text-gray-500 text-center">
                You haven&apos;t created any cairns yet.
              </p>
            </div>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-xl font-medium">Recent Visits</h2>
          {interactions.records.length > 0 ? (
            <div className="space-y-2">
              {interactions.records.map((record) => (
                <div key={record.uri} className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                  <p className="text-sm text-gray-600">
                    Visited on {new Date(record.value.createdAt).toLocaleDateString()}
                  </p>
                  {record.value.content && typeof record.value.content === "object" && "text" in record.value.content && (
                    <p className="text-sm mt-1">{String(record.value.content.text)}</p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 bg-gray-50 rounded-lg border border-gray-200">
              <p className="text-gray-500 text-center">
                No visits yet. Find cairns to interact with.
              </p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
