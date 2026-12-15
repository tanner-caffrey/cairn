import { NextRequest, NextResponse } from "next/server";
import { parseAtUri, type TokenDisplayStatus } from "@cairn-garden/sdk";
import { getCairnAgent, getSession } from "@/lib/session";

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
    const { cairnUri, tokenUri, status } = body as {
      cairnUri?: string;
      tokenUri?: string;
      status?: string;
    };

    if (!cairnUri || !tokenUri || (status !== "shown" && status !== "hidden")) {
      return NextResponse.json(
        {
          error:
            "cairnUri, tokenUri, and status ('shown' | 'hidden') are required",
        },
        { status: 400 }
      );
    }

    let creatorDid: string;
    try {
      creatorDid = parseAtUri(cairnUri).repo;
      parseAtUri(tokenUri);
    } catch {
      return NextResponse.json(
        { error: "Invalid cairnUri or tokenUri" },
        { status: 400 }
      );
    }

    if (creatorDid !== session.did) {
      return NextResponse.json(
        { error: "You can only moderate tokens on your own cairns" },
        { status: 403 }
      );
    }

    const record = await cairnAgent.setTokenDisplay(
      cairnUri,
      tokenUri,
      status as TokenDisplayStatus
    );

    return NextResponse.json({
      success: true,
      status: record.value.status,
      uri: record.uri,
    });
  } catch (error) {
    console.error("Moderate token error:", error);
    return NextResponse.json(
      { error: "Failed to update token display status" },
      { status: 500 }
    );
  }
}
