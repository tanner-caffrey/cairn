import { NextRequest, NextResponse } from "next/server";
import { getCairnAgent } from "@/lib/session";

export async function POST(request: NextRequest) {
  const cairnAgent = await getCairnAgent();

  if (!cairnAgent) {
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

    const interaction = await cairnAgent.interact(cairnUri, {
      content,
      acceptBlessing,
    });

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
