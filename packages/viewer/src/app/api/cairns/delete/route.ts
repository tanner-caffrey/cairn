import { NextRequest, NextResponse } from "next/server";
import { parseAtUri } from "@cairn-garden/sdk";
import { getCairnAgent, getSession } from "@/lib/session";
import { removeIndexedCairn } from "@/lib/discovery";
import { deleteShortCodeForCairn } from "@/lib/short-codes";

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
    const { cairnUri } = body;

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
        { error: "You can only delete your own cairns" },
        { status: 403 }
      );
    }

    await cairnAgent.deleteCairn(cairnUri);

    await Promise.allSettled([
      removeIndexedCairn(cairnUri),
      deleteShortCodeForCairn(cairnUri),
    ]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete cairn error:", error);
    return NextResponse.json(
      { error: "Failed to delete cairn" },
      { status: 500 }
    );
  }
}
