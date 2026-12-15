import { NextRequest, NextResponse } from "next/server";
import {
  CairnAgent,
  getCidFromBlobRef,
  parseAtUri,
  type CairnRecord,
  type TokenConfig,
  type VisitRecord,
} from "@cairn-garden/sdk";
import { getCairnAgent, getSession } from "@/lib/session";
import { getAgentForHandle } from "@/lib/pds";
import { isMockMode } from "@/lib/mock-data";
import { indexToken, indexVisit } from "@/lib/discovery";

const MAX_TEXT_LENGTH = 1000;

function validateAndNormalizeContent(
  rawContent: unknown,
  tokenConfig?: TokenConfig
): { content?: Record<string, unknown>; error?: string } {
  const defaultSymbol = tokenConfig?.defaultSymbol || "stone";
  const visitorChoosesSymbol = tokenConfig?.visitorChoosesSymbol !== false;
  const allowText = tokenConfig?.allowText !== false;
  const allowImage = tokenConfig?.allowImage === true;
  const allowLink = tokenConfig?.allowLink === true;

  if (rawContent === undefined || rawContent === null) {
    return { content: { $type: "symbol", symbol: defaultSymbol } };
  }

  if (typeof rawContent !== "object" || Array.isArray(rawContent)) {
    return { error: "Token content must be an object" };
  }

  const input = rawContent as Record<string, unknown>;
  const type = typeof input.$type === "string" ? input.$type : "symbol";

  const resolveSymbol = (val: unknown): string | undefined => {
    if (typeof val !== "string" || !val.trim()) return undefined;
    return visitorChoosesSymbol ? val.trim() : defaultSymbol;
  };

  if (type === "symbol") {
    const symbol = resolveSymbol(input.symbol) ?? defaultSymbol;
    return { content: { $type: "symbol", symbol } };
  }

  if (type === "text") {
    if (!allowText) {
      return { error: "Text tokens are not enabled on this cairn" };
    }
    const text = typeof input.text === "string" ? input.text.trim() : "";
    if (!text) {
      return { error: "Text token cannot be empty" };
    }
    if (text.length > MAX_TEXT_LENGTH) {
      return {
        error: `Text token exceeds ${MAX_TEXT_LENGTH} character limit`,
      };
    }
    const symbol = resolveSymbol(input.symbol);
    return {
      content: {
        $type: "text",
        text,
        ...(symbol ? { symbol } : {}),
      },
    };
  }

  if (type === "image") {
    if (!allowImage) {
      return { error: "Image tokens are not enabled on this cairn" };
    }
    const imageBlob = input.image ?? input.blob;
    if (!imageBlob || !getCidFromBlobRef(imageBlob)) {
      return { error: "A valid uploaded image blob is required" };
    }
    const alt =
      typeof input.alt === "string" && input.alt.trim()
        ? input.alt.trim().slice(0, 500)
        : undefined;
    const text =
      typeof input.text === "string" && input.text.trim()
        ? input.text.trim().slice(0, MAX_TEXT_LENGTH)
        : undefined;
    const symbol = resolveSymbol(input.symbol);
    return {
      content: {
        $type: "image",
        image: imageBlob,
        ...(alt ? { alt } : {}),
        ...(text ? { text } : {}),
        ...(symbol ? { symbol } : {}),
      },
    };
  }

  if (type === "link") {
    if (!allowLink) {
      return { error: "Link tokens are not enabled on this cairn" };
    }
    const rawUrl =
      typeof input.url === "string"
        ? input.url.trim()
        : typeof input.uri === "string"
          ? input.uri.trim()
          : "";
    if (!rawUrl) {
      return { error: "Link URL is required" };
    }
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      return { error: "Link tokens must use a valid https:// URL" };
    }
    if (parsedUrl.protocol !== "https:") {
      return { error: "Link tokens must use a valid https:// URL" };
    }
    const title =
      typeof input.title === "string" && input.title.trim()
        ? input.title.trim().slice(0, 200)
        : undefined;
    const text =
      typeof input.text === "string" && input.text.trim()
        ? input.text.trim().slice(0, MAX_TEXT_LENGTH)
        : undefined;
    const symbol = resolveSymbol(input.symbol);
    return {
      content: {
        $type: "link",
        url: parsedUrl.toString(),
        ...(title ? { title } : {}),
        ...(text ? { text } : {}),
        ...(symbol ? { symbol } : {}),
      },
    };
  }

  return { error: `Unsupported token content type: ${type}` };
}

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
    const { cairnUri, visitUri, content, acceptCharm } = body as {
      cairnUri?: string;
      visitUri?: string;
      content?: Record<string, unknown>;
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

    // Load cairn definition for tokenConfig validation and charm checks
    let cairn: CairnRecord | null = null;
    try {
      if (isMockMode() || "isMock" in session) {
        cairn = await cairnAgent.getCairnByUri(cairnUri);
      } else {
        const creatorAgent = await getAgentForHandle(creatorDid);
        if (creatorAgent) {
          const creatorCairnAgent = new CairnAgent({ agent: creatorAgent });
          cairn = await creatorCairnAgent.getCairnByUri(cairnUri);
        }
      }
    } catch (e) {
      console.error("Failed to fetch cairn definition for token:", e);
    }

    const validation = validateAndNormalizeContent(
      content,
      cairn?.value.tokenConfig
    );
    if (validation.error || !validation.content) {
      return NextResponse.json(
        { error: validation.error || "Invalid token content" },
        { status: 400 }
      );
    }

    // Auto-create a visit record first if visitUri was omitted
    let createdVisit: VisitRecord | null = null;
    let resolvedVisitUri =
      typeof visitUri === "string" && visitUri.trim() ? visitUri.trim() : "";

    if (!resolvedVisitUri) {
      createdVisit = await cairnAgent.visit(cairnUri);
      resolvedVisitUri = createdVisit.uri;
      await indexVisit(cairnUri, resolvedVisitUri).catch((err) => {
        console.error("Failed to index auto-created visit:", err);
      });
    }

    const token = await cairnAgent.leaveToken(cairnUri, resolvedVisitUri, {
      content: validation.content,
    });

    await indexToken(cairnUri, token.uri).catch((err) => {
      console.error("Failed to index token:", err);
    });

    // Check if the cairn grants a charm on token (or on the auto-created visit)
    let charmGranted: { text?: string; symbol?: string } | undefined;
    if (acceptCharm !== false && cairn?.value.charmConfig?.enabled) {
      const trigger = cairn.value.charmConfig.trigger;
      const triggerMatches =
        trigger === "on-token" ||
        trigger === "on-either" ||
        (Boolean(createdVisit) && trigger === "on-visit");

      if (triggerMatches) {
        try {
          await cairnAgent.acceptCharm(
            cairnUri,
            resolvedVisitUri,
            {
              text: cairn.value.charmConfig.text,
              symbol: cairn.value.charmConfig.symbol,
            },
            token.uri
          );
          charmGranted = {
            text: cairn.value.charmConfig.text,
            symbol: cairn.value.charmConfig.symbol,
          };
        } catch (e) {
          console.error("Failed to grant charm on token:", e);
        }
      }
    }

    return NextResponse.json({
      success: true,
      visit: createdVisit
        ? {
            uri: createdVisit.uri,
            cid: createdVisit.cid,
            ...createdVisit.value,
          }
        : { uri: resolvedVisitUri },
      token: {
        uri: token.uri,
        cid: token.cid,
        ...token.value,
      },
      ...(charmGranted ? { charmGranted } : {}),
    });
  } catch (error) {
    console.error("Token error:", error);
    return NextResponse.json(
      { error: "Failed to leave token" },
      { status: 500 }
    );
  }
}
