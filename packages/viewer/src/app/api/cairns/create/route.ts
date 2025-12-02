import { NextRequest, NextResponse } from "next/server";
import { getCairnAgent } from "@/lib/session";

export async function POST(request: NextRequest) {
  const cairnAgent = await getCairnAgent();

  if (!cairnAgent) {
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

    const cairn = await cairnAgent.createCairn({
      name,
      title,
      type,
      description,
      blessing,
      visitorTracking,
      showVisitorCount,
    });

    return NextResponse.json({
      success: true,
      cairn: {
        uri: cairn.uri,
        cid: cairn.cid,
        ...cairn.value,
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
