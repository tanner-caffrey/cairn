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
    const { cairnUri, visitUri, content } = await request.json();

    if (!cairnUri || !visitUri) {
      return NextResponse.json(
        { error: "Cairn URI and visit URI are required" },
        { status: 400 }
      );
    }

    const token = await cairnAgent.leaveToken(cairnUri, visitUri, { content });

    // Check if the cairn has a blessing triggered on token
    const creatorDid = cairnUri.split("/")[2];
    try {
      const creatorAgent = await getAgentForHandle(creatorDid);
      if (creatorAgent) {
        const creatorCairnAgent = new CairnAgent({ agent: creatorAgent });
        const cairn = await creatorCairnAgent.getCairnByUri(cairnUri);
        if (
          cairn?.value.blessingConfig?.enabled &&
          (cairn.value.blessingConfig.trigger === "on-token" ||
            cairn.value.blessingConfig.trigger === "on-either")
        ) {
          await cairnAgent.acceptBlessing(
            cairnUri,
            visitUri,
            {
              text: cairn.value.blessingConfig.text,
              symbol: cairn.value.blessingConfig.symbol,
            },
            token.uri
          );
        }
      }
    } catch (e) {
      console.error("Failed to check blessing on token:", e);
    }

    return NextResponse.json({
      success: true,
      token: {
        uri: token.uri,
        cid: token.cid,
        ...token.value,
      },
    });
  } catch (error) {
    console.error("Token error:", error);
    return NextResponse.json(
      { error: "Failed to leave token" },
      { status: 500 }
    );
  }
}
