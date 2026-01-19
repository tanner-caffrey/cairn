import { NextRequest, NextResponse } from "next/server";
import { getCairnAgent, getSession } from "@/lib/session";
import { enableCreatorTracking } from "@/lib/visitor-tracking";

export async function POST(request: NextRequest) {
  const [cairnAgent, session] = await Promise.all([
    getCairnAgent(),
    getSession(),
  ]);

  if (!cairnAgent || !session) {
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

    // Enable visitor tracking for this creator if tracking is enabled on the cairn
    if (visitorTracking?.enabled && !("isMock" in session)) {
      await enableCreatorTracking(session.did);
    }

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
