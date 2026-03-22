import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { NavBar } from "@/components/ui/NavBar";
import { BottomNav } from "@/components/ui/BottomNav";
import { PlantForm } from "./plant-form";

export const metadata: Metadata = {
  title: "Plant a Cairn | Cairn",
  description: "Plant a new cairn on the trail",
};

export default async function PlantPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  return (
    <div className="page">
      <NavBar showNav />

      <main className="page-content">
        <h1 style={{ fontSize: "var(--text-2xl)", marginBottom: "var(--space-8)" }}>
          Plant a Cairn
        </h1>
        <PlantForm />
      </main>

      <BottomNav />
    </div>
  );
}
