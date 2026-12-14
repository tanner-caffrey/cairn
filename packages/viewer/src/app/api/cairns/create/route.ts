import { NextRequest, NextResponse } from "next/server";
import { getCairnAgent, getSession } from "@/lib/session";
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
    const {
      name,
      title,
      description,
      imagery,
      imageAlt,
      tags,
      visibility,
      location,
      moderation,
      tokenConfig,
      blessingConfig,
      theme,
    } = body;

    if (!name || !title) {
      return NextResponse.json(
        { error: "Name and title are required" },
        { status: 400 }
      );
    }

    const cairn = await cairnAgent.createCairn({
      name,
      title,
      description,
      imagery,
      imageAlt,
      tags,
      visibility,
      location,
      moderation,
      tokenConfig,
      blessingConfig,
      theme,
    });

    // Store short code mapping in Redis for fast lookups
    const isMock = "isMock" in session;
    const shortCode = isMock
      ? generateShortCode()
      : await generateUniqueShortCode();

    if (!isMock) {
      await storeShortCode(shortCode, {
        cairnUri: cairn.uri,
        creatorDid: session.did,
        creatorHandle: session.handle || session.did,
        cairnName: name,
        createdAt: new Date().toISOString(),
      });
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
      { error: "Failed to raise cairn" },
      { status: 500 }
    );
  }
}
