import { NextRequest, NextResponse } from "next/server";
import { getCairnAgent, getSession } from "@/lib/session";
import { enableCreatorTracking } from "@/lib/visitor-tracking";
import { generateUniqueShortCode, generateShortCode, storeShortCode } from "@/lib/short-codes";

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
    const { name, title, type, description, imagery, imageAlt, blessing, visitorTracking, showVisitorCount, theme } = body;

    if (!name || !title || !type) {
      return NextResponse.json(
        { error: "Name, title, and type are required" },
        { status: 400 }
      );
    }

    // Generate short code before creating cairn so it can be included in the record
    // In mock mode, skip Redis uniqueness check
    const isMock = "isMock" in session;
    const shortCode = isMock ? generateShortCode() : await generateUniqueShortCode();

    const cairn = await cairnAgent.createCairn({
      name,
      title,
      type,
      description,
      shortCode,
      imagery,
      imageAlt,
      blessing,
      visitorTracking,
      showVisitorCount,
      theme,
    });

    // Store short code mapping in Redis for fast lookups
    if (!isMock) {
      await storeShortCode(shortCode, {
        cairnUri: cairn.uri,
        creatorDid: session.did,
        creatorHandle: session.handle || session.did,
        cairnName: name,
        createdAt: new Date().toISOString(),
      });
    }

    // Enable visitor tracking for this creator if tracking is enabled on the cairn
    if (visitorTracking?.enabled && !isMock) {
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
