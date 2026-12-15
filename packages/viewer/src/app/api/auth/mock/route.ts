import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isMockMode } from "@/lib/mock-data";

export async function POST() {
  if (!isMockMode()) {
    return NextResponse.json(
      { error: "Mock mode not available" },
      { status: 403 }
    );
  }

  const cookieStore = await cookies();
  cookieStore.set("cairn_mock", "true", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 7, // 1 week
    path: "/",
  });

  return NextResponse.json({ success: true });
}

export async function DELETE() {
  const cookieStore = await cookies();
  cookieStore.delete("cairn_mock");
  return NextResponse.json({ success: true });
}
