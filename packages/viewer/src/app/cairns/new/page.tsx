import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { CreateCairnForm } from "./create-form";

export default async function NewCairnPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  return (
    <main className="min-h-screen">
      <header className="p-6">
        <Link href="/dashboard" className="text-xl font-light tracking-tight hover:opacity-70 transition-opacity">
          Cairn
        </Link>
      </header>

      <div className="max-w-2xl mx-auto px-6 py-8 space-y-8">
        <div className="space-y-3">
          <h1 className="text-3xl sm:text-4xl font-light tracking-tight">Create a Cairn</h1>
          <p className="text-gray-500">
            A cairn is a digital shrine where others can visit, interact, and receive blessings.
          </p>
        </div>

        <CreateCairnForm />
      </div>
    </main>
  );
}
