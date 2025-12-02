import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";

export default async function DashboardPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  return (
    <main className="min-h-screen p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <header className="flex items-center justify-between">
          <Link href="/" className="text-2xl font-light tracking-tight">
            Cairn
          </Link>
          <div className="flex items-center gap-4">
            <span className="text-gray-600">{session.did}</span>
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
          <div className="p-6 bg-gray-50 rounded-lg border border-gray-200">
            <p className="text-gray-500 text-center">
              No blessing yet. Visit a cairn to receive one.
            </p>
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-medium">Blessing History</h2>
            <span className="text-sm text-gray-500">Past blessings you&apos;ve carried</span>
          </div>
          <div className="p-6 bg-gray-50 rounded-lg border border-gray-200">
            <p className="text-gray-500 text-center">
              Your blessing history will appear here as you visit cairns.
            </p>
          </div>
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
          <div className="p-6 bg-gray-50 rounded-lg border border-gray-200">
            <p className="text-gray-500 text-center">
              You haven&apos;t created any cairns yet.
            </p>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-xl font-medium">Recent Visits</h2>
          <div className="p-6 bg-gray-50 rounded-lg border border-gray-200">
            <p className="text-gray-500 text-center">
              No visits yet. Find cairns to interact with.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
