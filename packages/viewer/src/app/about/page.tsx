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
    <main className="min-h-screen p-8">
      <div className="max-w-2xl mx-auto space-y-12">
        <header>
          <Link href="/" className="text-sm text-gray-500 hover:text-gray-700">
            &larr; Back
          </Link>
        </header>

        <section className="space-y-4">
          <h1 className="text-4xl font-light">About Cairn</h1>
          <p className="text-lg text-gray-700 leading-relaxed">
            Cairn is a space for creating digital shrines on the decentralized
            ATProto network. Like the stone markers that guide travelers through
            wilderness, these digital cairns serve as waypoints for meaning,
            memory, and connection.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-light">What is a cairn?</h2>
          <p className="text-gray-700 leading-relaxed">
            A cairn is a digital space you create where others can visit,
            interact, and receive blessings. Each cairn has a type that defines
            its purpose and the kinds of interactions it invites.
          </p>
        </section>

        <section className="space-y-6">
          <h2 className="text-2xl font-light">Types of Cairns</h2>
          <div className="grid gap-4">
            {CAIRN_TYPES.map((type) => (
              <div
                key={type.name}
                className="flex items-start gap-4 p-4 bg-gray-50 rounded-lg"
              >
                <span className="text-3xl">{type.symbol}</span>
                <div>
                  <h3 className="font-medium">{type.name}</h3>
                  <p className="text-gray-600">{type.description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-light">Blessings</h2>
          <p className="text-gray-700 leading-relaxed">
            When you interact with a cairn, you may receive a blessing. You can
            carry one blessing at a time. When you receive a new blessing, your
            previous one is archived in your blessing history.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-light">Built on ATProto</h2>
          <p className="text-gray-700 leading-relaxed">
            Cairn is built on ATProto, the decentralized protocol behind
            Bluesky. Your cairns live in your personal data repository, and you
            own your data. Sign in with your Bluesky handle to get started.
          </p>
        </section>

        <footer className="pt-8 border-t border-gray-200">
          <Link
            href="/login"
            className="inline-block px-6 py-3 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors"
          >
            Get started
          </Link>
        </footer>
      </div>
    </main>
  );
}
