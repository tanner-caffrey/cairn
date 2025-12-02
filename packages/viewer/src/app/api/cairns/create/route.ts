import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";

export async function POST(request: NextRequest) {
  const session = await getSession();

  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { name, title, type, description, blessing, visitorTracking, showVisitorCount } = body;

    if (!name || !title || !type) {
      return NextResponse.json(
        { error: "Name, title, and type are required" },
        { status: 400 }
      );
    }

    // TODO: Use CairnAgent to create the cairn record
    // For now, return success to demonstrate the flow
    // In production, we'd use the actual OAuth session to create the record

    return NextResponse.json({
      success: true,
      cairn: {
        name,
        title,
        type,
        description,
        blessing,
        visitorTracking,
        showVisitorCount,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("Create cairn error:", error);
    return NextResponse.json(
      { error: "Failed to create cairn" },
      { status: 500 }
    );
  }
}
