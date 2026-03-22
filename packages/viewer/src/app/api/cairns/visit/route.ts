import { NextRequest, NextResponse } from "next/server";
import { getCairnAgent, getSession } from "@/lib/session";
import { CairnAgent } from "@cairn-garden/sdk";
import { getAgentForHandle } from "@/lib/pds";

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
    const { cairnUri } = await request.json();

    if (!cairnUri) {
      return NextResponse.json(
        { error: "Cairn URI is required" },
        { status: 400 }
      );
    }

    const visit = await cairnAgent.visit(cairnUri);

    // Check if the cairn has a blessing triggered on visit
    const creatorDid = cairnUri.split("/")[2];
    try {
      const creatorAgent = await getAgentForHandle(creatorDid);
      if (creatorAgent) {
        const creatorCairnAgent = new CairnAgent({ agent: creatorAgent });
        const cairn = await creatorCairnAgent.getCairnByUri(cairnUri);
        if (
          cairn?.value.blessingConfig?.enabled &&
          (cairn.value.blessingConfig.trigger === "on-visit" ||
            cairn.value.blessingConfig.trigger === "on-either")
        ) {
          await cairnAgent.acceptBlessing(
            cairnUri,
            visit.uri,
            {
              text: cairn.value.blessingConfig.text,
              symbol: cairn.value.blessingConfig.symbol,
            }
          );
        }
      }
    } catch (e) {
      console.error("Failed to check blessing on visit:", e);
    }

    return NextResponse.json({
      success: true,
      visit: {
        uri: visit.uri,
        cid: visit.cid,
        ...visit.value,
      },
    });
  } catch (error) {
    console.error("Visit error:", error);
    return NextResponse.json(
      { error: "Failed to record visit" },
      { status: 500 }
    );
  }
}
