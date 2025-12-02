import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { ActionBar, Card } from "@/components/srcl";
import { CreateCairnForm } from "./create-form";

export default async function NewCairnPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  return (
    <div className="page">
      <ActionBar
        left={
          <Link href="/dashboard" style={{ textDecoration: "none" }}>
            Cairn
          </Link>
        }
      />

      <main className="page-content">
        <Card title="Create a Cairn">
          <div className="stack">
            <p className="text-muted">
              A cairn is a digital shrine where others can visit, interact, and receive blessings.
            </p>
            <CreateCairnForm />
          </div>
        </Card>
      </main>
    </div>
  );
}
