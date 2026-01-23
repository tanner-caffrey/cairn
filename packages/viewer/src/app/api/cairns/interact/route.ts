import { NextRequest, NextResponse } from "next/server";
import { getCairnAgent, getSession } from "@/lib/session";
import { recordVisitor } from "@/lib/visitor-tracking";
import { CairnAgent } from "@cairn-garden/sdk";
import { getAgentForHandle, resolveDidToHandle } from "@/lib/pds";

export async function POST(request: NextRequest) {
  const [cairnAgent, session] = await Promise.all([
    getCairnAgent(),
    getSession(),
  ]);

  if (!cairnAgent || !session) {
    return NextResponse.json(
      { error: "Not authenticated" },
      { status: 401 }
    );
  }

  try {
    const { cairnUri, content, acceptBlessing } = await request.json();

    if (!cairnUri) {
      return NextResponse.json(
        { error: "Cairn URI is required" },
        { status: 400 }
      );
    }

    // Record the interaction to visitor's repo
    const interaction = await cairnAgent.interact(cairnUri, {
      content,
      acceptBlessing,
    });

    // Get cairn details to check tracking config
    const creatorDid = cairnUri.split("/")[2];
    let cairn = null;

    try {
      const creatorAgent = await getAgentForHandle(creatorDid);
      if (creatorAgent) {
        const creatorCairnAgent = new CairnAgent({ agent: creatorAgent });
        cairn = await creatorCairnAgent.getCairnByUri(cairnUri);
      }
    } catch (e) {
      console.error("Failed to fetch cairn for tracking:", e);
    }

    // Record visitor if tracking is enabled (don't fail the interaction if this fails)
    if (cairn && !("isMock" in session)) {
      // Resolve visitor's handle from their DID
      const visitorHandle = await resolveDidToHandle(session.did);

      const visitorResult = await recordVisitor({
        cairnUri,
        creatorDid,
        interactionUri: interaction.uri,
        visitorInfo: {
          did: session.did,
          handle: visitorHandle || undefined,
        },
        content,
        trackingConfig: cairn.value.visitorTracking,
      });

      if (!visitorResult.success) {
        console.warn("Visitor recording failed:", visitorResult.error);
      }
    }

    return NextResponse.json({
      success: true,
      interaction: {
        uri: interaction.uri,
        cid: interaction.cid,
        ...interaction.value,
      },
    });
  } catch (error) {
    console.error("Interaction error:", error);
    return NextResponse.json(
      { error: "Failed to record interaction" },
      { status: 500 }
    );
  }
}
