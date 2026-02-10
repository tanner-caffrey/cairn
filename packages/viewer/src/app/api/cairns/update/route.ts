import { NextRequest, NextResponse } from "next/server";
import { getCairnAgent, getSession } from "@/lib/session";
import { enableCreatorTracking, disableCreatorTracking, isTrackingEnabled } from "@/lib/visitor-tracking";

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
    const { cairnUri, title, description, imagery, imageAlt, blessing, visitorTracking, showVisitorCount, theme } = body;

    if (!cairnUri) {
      return NextResponse.json(
        { error: "Cairn URI is required" },
        { status: 400 }
      );
    }

    // Verify the user owns this cairn
    const creatorDid = cairnUri.split("/")[2];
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
      blessing,
      visitorTracking,
      showVisitorCount,
      theme,
    });

    // Update creator tracking based on new settings
    if (!("isMock" in session)) {
      if (visitorTracking?.enabled) {
        await enableCreatorTracking(session.did);
      } else {
        // Check if any other cairns have tracking enabled before disabling
        const allCairns = await cairnAgent.listCairns(session.did);
        const hasOtherTrackingEnabled = allCairns.records.some(
          (cairn: { uri: string; value: { visitorTracking?: { enabled?: boolean } } }) =>
            cairn.uri !== cairnUri && cairn.value.visitorTracking?.enabled
        );
        if (!hasOtherTrackingEnabled) {
          await disableCreatorTracking(session.did);
        }
      }
    }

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
