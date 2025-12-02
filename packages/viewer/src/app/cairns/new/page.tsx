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
    <main className="min-h-screen p-8">
      <div className="max-w-2xl mx-auto space-y-8">
        <header>
          <Link href="/dashboard" className="text-sm text-gray-500 hover:text-gray-700">
            &larr; Back to dashboard
          </Link>
        </header>

        <div className="space-y-2">
          <h1 className="text-3xl font-light">Create a Cairn</h1>
          <p className="text-gray-600">
            A cairn is a digital shrine where others can visit, interact, and receive blessings.
          </p>
        </div>

        <CreateCairnForm />
      </div>
    </main>
  );
}
