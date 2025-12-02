import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col">
      <header className="p-6 flex justify-end">
        <Link
          href="/login"
          className="text-sm text-gray-600 hover:text-gray-900 transition-colors"
        >
          Sign in
        </Link>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center p-8">
        <div className="max-w-2xl text-center space-y-12">
          <div className="space-y-6">
            <div className="flex justify-center gap-4 text-4xl opacity-60">
              <span>🙏</span>
              <span>🕯️</span>
              <span>🌿</span>
              <span>👁️</span>
            </div>
            <h1 className="text-6xl sm:text-7xl font-extralight tracking-tight">
              Cairn
            </h1>
            <p className="text-xl sm:text-2xl text-gray-500 font-light max-w-md mx-auto leading-relaxed">
              Digital shrines for prayer, memory, offering, and witness.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/login"
              className="px-8 py-4 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-all hover:shadow-lg text-lg"
            >
              Get started
            </Link>
            <Link
              href="/about"
              className="px-8 py-4 border border-gray-200 rounded-xl hover:border-gray-300 hover:bg-gray-50 transition-all text-lg"
            >
              Learn more
            </Link>
          </div>
        </div>
      </div>

      <footer className="p-6 text-center text-sm text-gray-400">
        Built on ATProto
      </footer>
    </main>
  );
}
