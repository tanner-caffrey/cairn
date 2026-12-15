import { NextRequest, NextResponse } from "next/server";
import { parseAtUri } from "@cairn-garden/sdk";
import { getCairnAgent, getSession } from "@/lib/session";
import { resolveDidToHandle } from "@/lib/pds";
import { indexCairn } from "@/lib/discovery";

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
      cairnUri,
      title,
      description,
      imagery,
      imageAlt,
      tags,
      visibility,
      moderation,
      tokenConfig,
      charmConfig,
      theme,
    } = body;

    if (!cairnUri || typeof cairnUri !== "string") {
      return NextResponse.json(
        { error: "Cairn URI is required" },
        { status: 400 }
      );
    }

    let creatorDid: string;
    try {
      creatorDid = parseAtUri(cairnUri).repo;
    } catch {
      return NextResponse.json({ error: "Invalid cairn URI" }, { status: 400 });
    }

    if (creatorDid !== session.did) {
      return NextResponse.json(
        { error: "You can only update your own cairns" },
        { status: 403 }
      );
    }

    const updatedCairn = await cairnAgent.updateCairn(cairnUri, {
      title,
      description,
      imagery,
      imageAlt,
      tags,
      visibility,
      moderation,
      tokenConfig,
      charmConfig,
      theme,
    });

    const creatorHandle =
      session.handle ||
      (await resolveDidToHandle(session.did)) ||
      session.did;

    // Refresh discovery index (automatically removes from public set if switched to unlisted)
    await indexCairn(updatedCairn, creatorHandle).catch((err) => {
      console.error("Failed to refresh cairn index after update:", err);
    });

    return NextResponse.json({
      success: true,
      cairn: {
        uri: updatedCairn.uri,
        cid: updatedCairn.cid,
        ...updatedCairn.value,
      },
    });
  } catch (error) {
    console.error("Update cairn error:", error);
    return NextResponse.json(
      { error: "Failed to update cairn" },
      { status: 500 }
    );
  }
}
