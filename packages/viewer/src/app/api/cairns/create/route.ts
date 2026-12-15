import { NextRequest, NextResponse } from "next/server";
import { getCairnAgent, getSession } from "@/lib/session";
import { canRaiseCairn } from "@/lib/allowlist";
import { resolveDidToHandle } from "@/lib/pds";
import { getOrCreateShortCodeForCairn } from "@/lib/short-codes";
import { indexCairn } from "@/lib/discovery";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function POST(request: NextRequest) {
  const [cairnAgent, session] = await Promise.all([
    getCairnAgent(),
    getSession(),
  ]);

  if (!cairnAgent || !session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const allowed = await canRaiseCairn(session.did);
  if (!allowed) {
    return NextResponse.json(
      {
        error:
          "Raising new cairns is currently limited to early stewards. Any ATProto account can visit cairns, leave tokens, and carry charms.",
      },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const {
      name,
      title,
      description,
      imagery,
      imageAlt,
      tags,
      visibility,
      moderation,
      tokenConfig,
      charmConfig,
      theme,
    } = body;

    const trimmedName = typeof name === "string" ? name.trim().toLowerCase() : "";
    const trimmedTitle = typeof title === "string" ? title.trim() : "";

    if (!trimmedName || !trimmedTitle) {
      return NextResponse.json(
        { error: "Name and title are required" },
        { status: 400 }
      );
    }

    if (trimmedName.length > 128 || !SLUG_PATTERN.test(trimmedName)) {
      return NextResponse.json(
        {
          error:
            "Slug must use lowercase letters, numbers, and hyphens (max 128 characters)",
        },
        { status: 400 }
      );
    }

    const cairn = await cairnAgent.createCairn({
      name: trimmedName,
      title: trimmedTitle,
      description,
      imagery,
      imageAlt,
      tags,
      visibility,
      moderation,
      tokenConfig,
      charmConfig,
      theme,
    });

    const creatorHandle =
      session.handle ||
      (await resolveDidToHandle(session.did)) ||
      session.did;

    // Best-effort discovery indexing & short code generation
    const [, shortCodeResult] = await Promise.allSettled([
      indexCairn(cairn, creatorHandle),
      getOrCreateShortCodeForCairn({
        cairnUri: cairn.uri,
        creatorDid: session.did,
        creatorHandle,
        cairnName: trimmedName,
      }),
    ]);

    const shortCode =
      shortCodeResult.status === "fulfilled" ? shortCodeResult.value : null;

    return NextResponse.json({
      success: true,
      cairn: {
        uri: cairn.uri,
        cid: cairn.cid,
        ...cairn.value,
      },
      shortCode,
    });
  } catch (error) {
    console.error("Create cairn error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to raise cairn";
    const status = message.toLowerCase().includes("already exists") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
