import Link from "next/link";

const CAIRN_TYPES = [
  {
    name: "Prayer",
    symbol: "🙏",
    description: "A place for spiritual intentions and quiet reflection.",
  },
  {
    name: "Memorial",
    symbol: "🕯️",
    description: "A place to honor and remember those who have passed.",
  },
  {
    name: "Offering",
    symbol: "🌿",
    description: "A place to leave symbolic gifts and gratitude.",
  },
  {
    name: "Witness",
    symbol: "👁️",
    description: "A place to acknowledge truth and bear witness.",
  },
];

export default function AboutPage() {
  return (
    <main className="min-h-screen">
      <header className="p-6">
        <Link href="/" className="text-xl font-light tracking-tight hover:opacity-70 transition-opacity">
          Cairn
        </Link>
      </header>

      <div className="max-w-2xl mx-auto px-6 py-12 space-y-16">
        <section className="space-y-6">
          <h1 className="text-4xl sm:text-5xl font-extralight tracking-tight">About Cairn</h1>
          <p className="text-lg sm:text-xl text-gray-600 leading-relaxed">
            Cairn is a space for creating digital shrines on the decentralized
            ATProto network. Like the stone markers that guide travelers through
            wilderness, these digital cairns serve as waypoints for meaning,
            memory, and connection.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-light">What is a cairn?</h2>
          <p className="text-gray-600 leading-relaxed">
            A cairn is a digital space you create where others can visit,
            interact, and receive blessings. Each cairn has a type that defines
            its purpose and the kinds of interactions it invites.
          </p>
        </section>

        <section className="space-y-6">
          <h2 className="text-2xl font-light">Types of Cairns</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {CAIRN_TYPES.map((type) => (
              <div
                key={type.name}
                className="flex items-start gap-4 p-5 bg-gray-50 rounded-2xl border border-gray-100"
              >
                <span className="text-3xl">{type.symbol}</span>
                <div>
                  <h3 className="font-medium text-gray-900">{type.name}</h3>
                  <p className="text-sm text-gray-500 mt-1">{type.description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-light">Blessings</h2>
          <p className="text-gray-600 leading-relaxed">
            When you interact with a cairn, you may receive a blessing. You can
            carry one blessing at a time. When you receive a new blessing, your
            previous one is archived in your blessing history.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-light">Built on ATProto</h2>
          <p className="text-gray-600 leading-relaxed">
            Cairn is built on ATProto, the decentralized protocol behind
            Bluesky. Your cairns live in your personal data repository, and you
            own your data. Sign in with your Bluesky handle to get started.
          </p>
        </section>

        <section className="pt-8 border-t border-gray-100 flex flex-col sm:flex-row gap-4">
          <Link
            href="/login"
            className="inline-flex justify-center px-8 py-4 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-all text-lg"
          >
            Get started
          </Link>
          <Link
            href="/"
            className="inline-flex justify-center px-8 py-4 border border-gray-200 rounded-xl hover:bg-gray-50 transition-all text-lg"
          >
            Back home
          </Link>
        </section>
      </div>
    </main>
  );
}
