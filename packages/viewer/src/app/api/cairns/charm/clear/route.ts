import { NextResponse } from "next/server";
import { getCairnAgent, getSession } from "@/lib/session";

export async function POST() {
  const [cairnAgent, session] = await Promise.all([
    getCairnAgent(),
    getSession(),
  ]);

  if (!cairnAgent || !session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  try {
    await cairnAgent.setDownCharm();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Clear charm error:", error);
    return NextResponse.json(
      { error: "Failed to set down charm" },
      { status: 500 }
    );
  }
}
