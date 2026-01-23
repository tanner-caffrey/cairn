import { Redis } from "@upstash/redis";
import { getOAuthClient } from "./oauth";
import { CairnAgent } from "@cairn-garden/sdk";
import { Agent } from "@atproto/api";

const redis = new Redis({
  url: process.env.KV_REST_API_URL!,
  token: process.env.KV_REST_API_TOKEN!,
});

const TRACKING_PREFIX = "visitor-tracking";

export interface TrackingConfig {
  creatorDid: string;
  enabled: boolean;
  enabledAt: string;
}

/**
 * Enable visitor tracking for a creator.
 * This marks that the creator consents to having their session used for recording visitors.
 */
export async function enableCreatorTracking(creatorDid: string): Promise<void> {
  const config: TrackingConfig = {
    creatorDid,
    enabled: true,
    enabledAt: new Date().toISOString(),
  };
  await redis.set(`${TRACKING_PREFIX}:${creatorDid}`, config);
}

/**
 * Disable visitor tracking for a creator.
 */
export async function disableCreatorTracking(creatorDid: string): Promise<void> {
  await redis.del(`${TRACKING_PREFIX}:${creatorDid}`);
}

/**
 * Check if a creator has tracking enabled.
 */
export async function isTrackingEnabled(creatorDid: string): Promise<boolean> {
  const config = await redis.get<TrackingConfig>(`${TRACKING_PREFIX}:${creatorDid}`);
  return config?.enabled ?? false;
}

/**
 * Get a CairnAgent for a creator to record visitors.
 * Returns null if the creator's session cannot be restored.
 */
export async function getCreatorAgent(creatorDid: string): Promise<CairnAgent | null> {
  try {
    const oauthSession = await getOAuthClient().restore(creatorDid);
    if (!oauthSession) {
      return null;
    }
    const agent = new Agent(oauthSession.session);
    return new CairnAgent({ agent });
  } catch (error) {
    console.error("Failed to restore creator session:", error);
    return null;
  }
}

export type TrackingPreset = "none" | "anonymous" | "guestbook" | "full";

export interface VisitorTrackingConfig {
  enabled?: boolean;
  preset?: TrackingPreset;
  fields?: string[];
  previewLength?: number;
  visibility?: "private" | "creator-only" | "public";
}

export interface VisitorInfo {
  did?: string;
  handle?: string;
  displayName?: string;
}

/**
 * Determine what visitor data to record based on tracking config.
 */
export function getTrackingFields(config: VisitorTrackingConfig | undefined): {
  includeIdentity: boolean;
  includePreview: boolean;
  includeContent: boolean;
  previewLength: number;
} {
  if (!config?.enabled) {
    return {
      includeIdentity: false,
      includePreview: false,
      includeContent: false,
      previewLength: 0,
    };
  }

  const preset = config.preset || "none";
  const fields = config.fields || [];

  switch (preset) {
    case "none":
      return {
        includeIdentity: false,
        includePreview: false,
        includeContent: false,
        previewLength: 0,
      };
    case "anonymous":
      return {
        includeIdentity: false,
        includePreview: false,
        includeContent: false,
        previewLength: 0,
      };
    case "guestbook":
      return {
        includeIdentity: true,
        includePreview: true,
        includeContent: false,
        previewLength: config.previewLength || 200,
      };
    case "full":
      return {
        includeIdentity: true,
        includePreview: false,
        includeContent: true,
        previewLength: 0,
      };
    default:
      // Custom fields configuration
      return {
        includeIdentity: fields.includes("identity"),
        includePreview: fields.includes("preview"),
        includeContent: fields.includes("content"),
        previewLength: config.previewLength || 200,
      };
  }
}

/**
 * Record a visitor interaction to the creator's repo.
 * This is called after a visitor successfully interacts with a cairn.
 */
export async function recordVisitor(params: {
  cairnUri: string;
  creatorDid: string;
  interactionUri: string;
  visitorInfo: VisitorInfo;
  content?: unknown;
  trackingConfig: VisitorTrackingConfig | undefined;
}): Promise<{ success: boolean; error?: string }> {
  const { cairnUri, creatorDid, interactionUri, visitorInfo, content, trackingConfig } = params;

  // Check if tracking is enabled for this cairn
  if (!trackingConfig?.enabled) {
    return { success: true }; // Not an error, just nothing to record
  }

  // Check if creator has global tracking consent
  const hasConsent = await isTrackingEnabled(creatorDid);
  if (!hasConsent) {
    return { success: false, error: "Creator has not enabled visitor tracking" };
  }

  // Get creator's agent
  const creatorAgent = await getCreatorAgent(creatorDid);
  if (!creatorAgent) {
    return { success: false, error: "Could not restore creator session" };
  }

  // Determine what to record based on tracking config
  const fields = getTrackingFields(trackingConfig);

  // Build visitor info based on tracking settings
  const recordVisitorInfo = fields.includeIdentity ? visitorInfo : undefined;

  // Build content preview
  let contentPreview: string | undefined;
  if (fields.includePreview && content) {
    // Extract meaningful text from content object
    let contentStr: string;
    if (typeof content === "string") {
      contentStr = content;
    } else if (content && typeof content === "object") {
      // Extract text from common content fields
      const contentObj = content as Record<string, unknown>;
      contentStr = (contentObj.text as string)
        || (contentObj.message as string)
        || (contentObj.intention as string)
        || (contentObj.statement as string)
        || (contentObj.offering as string)
        || (contentObj.note as string)
        || "";
    } else {
      contentStr = "";
    }
    contentPreview = contentStr.slice(0, fields.previewLength);
  }

  try {
    await creatorAgent.recordVisitor(
      cairnUri,
      interactionUri,
      recordVisitorInfo,
      contentPreview
    );
    return { success: true };
  } catch (error) {
    console.error("Failed to record visitor:", error);
    return { success: false, error: "Failed to write visitor record" };
  }
}
