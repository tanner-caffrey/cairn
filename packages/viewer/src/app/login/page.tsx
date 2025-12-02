import { Suspense } from "react";
import Link from "next/link";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="min-h-screen flex flex-col">
      <header className="p-6">
        <Link href="/" className="text-xl font-light tracking-tight hover:opacity-70 transition-opacity">
          Cairn
        </Link>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center p-8">
        <div className="w-full max-w-sm space-y-8">
          <div className="text-center space-y-2">
            <h1 className="text-2xl font-medium">Welcome back</h1>
            <p className="text-gray-500">Sign in with your ATProto handle</p>
          </div>

          <Suspense fallback={<div className="h-48 flex items-center justify-center text-gray-400">Loading...</div>}>
            <LoginForm />
          </Suspense>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-gray-200" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-4 bg-white text-gray-500">New to ATProto?</span>
            </div>
          </div>

          <p className="text-center text-sm text-gray-500">
            <a
              href="https://bsky.app"
              target="_blank"
              rel="noopener noreferrer"
              className="text-gray-900 hover:underline font-medium"
            >
              Create an account on Bluesky
            </a>
          </p>
        </div>
      </div>
    </main>
  );
}
