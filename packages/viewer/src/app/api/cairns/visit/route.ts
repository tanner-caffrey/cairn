import { NextRequest, NextResponse } from "next/server";
import { CairnAgent, parseAtUri, type CairnRecord } from "@cairn-garden/sdk";
import { getCairnAgent, getSession } from "@/lib/session";
import { getAgentForHandle } from "@/lib/pds";
import { isMockMode } from "@/lib/mock-data";
import { indexVisit } from "@/lib/discovery";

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
    const body = await request.json();
    const { cairnUri, acceptCharm } = body as {
      cairnUri?: string;
      acceptCharm?: boolean;
    };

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

    const visit = await cairnAgent.visit(cairnUri);

    await indexVisit(cairnUri, visit.uri).catch((err) => {
      console.error("Failed to index visit:", err);
    });

    // Check if the cairn grants a charm on visit
    let charmGranted: { text?: string; symbol?: string } | undefined;
    if (acceptCharm !== false) {
      try {
        let cairn: CairnRecord | null = null;
        if (isMockMode() || "isMock" in session) {
          cairn = await cairnAgent.getCairnByUri(cairnUri);
        } else {
          const creatorAgent = await getAgentForHandle(creatorDid);
          if (creatorAgent) {
            const creatorCairnAgent = new CairnAgent({ agent: creatorAgent });
            cairn = await creatorCairnAgent.getCairnByUri(cairnUri);
          }
        }

        const charmConfig = cairn?.value.charmConfig;
        if (
          charmConfig?.enabled &&
          (charmConfig.trigger === "on-visit" ||
            charmConfig.trigger === "on-either")
        ) {
          await cairnAgent.acceptCharm(cairnUri, visit.uri, {
            text: charmConfig.text,
            symbol: charmConfig.symbol,
          });
          charmGranted = {
            text: charmConfig.text,
            symbol: charmConfig.symbol,
          };
        }
      } catch (e) {
        console.error("Failed to check charm on visit:", e);
      }
    }

    return NextResponse.json({
      success: true,
      visit: {
        uri: visit.uri,
        cid: visit.cid,
        ...visit.value,
      },
      ...(charmGranted ? { charmGranted } : {}),
    });
  } catch (error) {
    console.error("Visit error:", error);
    return NextResponse.json(
      { error: "Failed to record visit" },
      { status: 500 }
    );
  }
}
