import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";

export async function POST(request: NextRequest) {
  const session = await getSession();

  if (!session) {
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

    // TODO: Use the CairnAgent to record the interaction
    // For now, just return success to demonstrate the flow
    // In production, we'd use the actual OAuth session to create the interaction record

    return NextResponse.json({
      success: true,
      message: "Interaction recorded",
      cairnUri,
      content,
      acceptBlessing,
    });
  } catch (error) {
    console.error("Interaction error:", error);
    return NextResponse.json(
      { error: "Failed to record interaction" },
      { status: 500 }
    );
  }
}
