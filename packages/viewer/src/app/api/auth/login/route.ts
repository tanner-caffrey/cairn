import { NextRequest, NextResponse } from "next/server";
import { getOAuthClient } from "@/lib/oauth";

export async function POST(request: NextRequest) {
  try {
    const { handle } = await request.json();

    if (!handle || typeof handle !== "string") {
      return NextResponse.json(
        { error: "Handle is required" },
        { status: 400 }
      );
    }

    const url = await getOAuthClient().authorize(handle);

    return NextResponse.json({ url });
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "Failed to start authorization" },
      { status: 500 }
    );
  }
}
