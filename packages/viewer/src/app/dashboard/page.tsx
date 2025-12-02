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
    <main className="min-h-screen">
      <header className="sticky top-0 bg-white/80 backdrop-blur-sm border-b border-gray-100 z-10">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link href="/" className="text-xl font-light tracking-tight hover:opacity-70 transition-opacity">
            Cairn
          </Link>
          <div className="flex items-center gap-4">
            <span className="text-gray-400 text-sm truncate max-w-[200px] hidden sm:block">{session.did}</span>
            <form action="/api/auth/logout" method="POST">
              <button
                type="submit"
                className="text-sm text-gray-500 hover:text-gray-900 transition-colors"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-6 py-8 space-y-10">
        <section className="space-y-4">
          <h2 className="text-lg font-medium text-gray-900">Your Blessing</h2>
          {blessing ? (
            <div className="p-6 bg-gradient-to-br from-amber-50 to-orange-50 rounded-2xl border border-amber-100">
              <div className="flex items-center gap-4">
                <span className="text-4xl">{blessing.value.content?.symbol || "✨"}</span>
                <div>
                  <p className="font-medium text-gray-900">{blessing.value.content?.text || "A blessing"}</p>
                  <p className="text-sm text-amber-700/70 mt-1">
                    Received {new Date(blessing.value.receivedAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-8 bg-gray-50 rounded-2xl border border-gray-100 text-center">
              <p className="text-gray-400">
                No blessing yet. Visit a cairn to receive one.
              </p>
            </div>
          )}
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium text-gray-900">Blessing History</h2>
            <span className="text-xs text-gray-400 uppercase tracking-wide">Past blessings</span>
          </div>
          {history.records.length > 0 ? (
            <div className="space-y-2">
              {history.records.map((record) => (
                <div key={record.uri} className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">{record.value.content?.symbol || "✨"}</span>
                    <div>
                      <p className="text-sm text-gray-700">{record.value.content?.text || "A blessing"}</p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {new Date(record.value.receivedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 bg-gray-50 rounded-2xl border border-gray-100 text-center">
              <p className="text-gray-400">
                Your blessing history will appear here.
              </p>
            </div>
          )}
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium text-gray-900">Your Cairns</h2>
            <Link
              href="/cairns/new"
              className="px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-all text-sm font-medium"
            >
              Create cairn
            </Link>
          </div>
          {cairns.records.length > 0 ? (
            <div className="grid gap-3">
              {cairns.records.map((record) => (
                <Link
                  key={record.uri}
                  href={`/c/${session.did}/${record.value.name}`}
                  className="block p-4 bg-white rounded-xl border border-gray-100 hover:border-gray-200 hover:shadow-sm transition-all group"
                >
                  <div className="flex items-center gap-4">
                    <span className="text-2xl group-hover:scale-110 transition-transform">{CAIRN_SYMBOLS[record.value.type] || "🪨"}</span>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900 truncate">{record.value.title}</p>
                      <p className="text-sm text-gray-400">{record.value.type} · /{record.value.name}</p>
                    </div>
                    <svg className="w-5 h-5 text-gray-300 group-hover:text-gray-400 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="p-8 bg-gray-50 rounded-2xl border border-gray-100 text-center">
              <p className="text-gray-400 mb-4">
                You haven&apos;t created any cairns yet.
              </p>
              <Link
                href="/cairns/new"
                className="inline-block px-6 py-3 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-all text-sm font-medium"
              >
                Create your first cairn
              </Link>
            </div>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-medium text-gray-900">Recent Visits</h2>
          {interactions.records.length > 0 ? (
            <div className="space-y-2">
              {interactions.records.map((record) => (
                <div key={record.uri} className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                  <p className="text-sm text-gray-500">
                    Visited on {new Date(record.value.createdAt).toLocaleDateString()}
                  </p>
                  {record.value.content && typeof record.value.content === "object" && "text" in record.value.content && (
                    <p className="text-sm text-gray-700 mt-1">{String(record.value.content.text)}</p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 bg-gray-50 rounded-2xl border border-gray-100 text-center">
              <p className="text-gray-400">
                No visits yet. Find cairns to interact with.
              </p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
