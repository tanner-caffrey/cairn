import type {
  CairnRecord,
  BlessingRecord,
  HistoryRecord,
  InteractionRecord,
  VisitorRecord,
} from "@cairn-garden/sdk";

export const MOCK_USER = {
  did: "did:plc:mock-user-123",
  handle: "pilgrim.test",
};

const now = new Date().toISOString();
const yesterday = new Date(Date.now() - 86400000).toISOString();
const lastWeek = new Date(Date.now() - 604800000).toISOString();

export const MOCK_CAIRNS: CairnRecord[] = [
  {
    uri: `at://${MOCK_USER.did}/garden.cairn.definition/forest-shrine`,
    cid: "mock-cid-1",
    value: {
      $type: "garden.cairn.definition",
      name: "forest-shrine",
      type: "prayer",
      title: "Forest Shrine",
      description: "A quiet place among the digital trees. Leave your intentions here.",
      blessing: {
        enabled: true,
        text: "May the forest guide your path",
        symbol: "🌲",
      },
      visitorTracking: { enabled: true, preset: "guestbook" },
      showVisitorCount: true,
      createdAt: lastWeek,
    },
  },
  {
    uri: `at://${MOCK_USER.did}/garden.cairn.definition/memory-well`,
    cid: "mock-cid-2",
    value: {
      $type: "garden.cairn.definition",
      name: "memory-well",
      type: "memorial",
      title: "Memory Well",
      description: "A place to remember those who have passed. Drop a memory into the well.",
      blessing: {
        enabled: true,
        text: "Their light lives on through you",
        symbol: "🕯️",
      },
      visitorTracking: { enabled: true, preset: "anonymous" },
      showVisitorCount: true,
      createdAt: lastWeek,
    },
  },
  {
    uri: `at://${MOCK_USER.did}/garden.cairn.definition/gratitude-altar`,
    cid: "mock-cid-3",
    value: {
      $type: "garden.cairn.definition",
      name: "gratitude-altar",
      type: "offering",
      title: "Gratitude Altar",
      description: "Leave an offering of thanks. What are you grateful for today?",
      blessing: {
        enabled: true,
        text: "Gratitude multiplies what you have",
        symbol: "🌿",
      },
      visitorTracking: { enabled: true, preset: "full" },
      showVisitorCount: true,
      createdAt: yesterday,
    },
  },
];

export const MOCK_BLESSING: BlessingRecord = {
  uri: `at://${MOCK_USER.did}/garden.cairn.blessing/self`,
  cid: "mock-blessing-cid",
  value: {
    $type: "garden.cairn.blessing",
    cairn: MOCK_CAIRNS[0].uri,
    interaction: `at://${MOCK_USER.did}/garden.cairn.interaction/mock-interaction-1`,
    content: {
      text: "May the forest guide your path",
      symbol: "🌲",
    },
    receivedAt: yesterday,
  },
};

export const MOCK_HISTORY: HistoryRecord[] = [
  {
    uri: `at://${MOCK_USER.did}/garden.cairn.history/1`,
    cid: "mock-history-cid-1",
    value: {
      $type: "garden.cairn.history",
      cairn: MOCK_CAIRNS[1].uri,
      interaction: `at://${MOCK_USER.did}/garden.cairn.interaction/mock-interaction-0`,
      content: {
        text: "Their light lives on through you",
        symbol: "🕯️",
      },
      receivedAt: lastWeek,
    },
  },
];

export const MOCK_INTERACTIONS: InteractionRecord[] = [
  {
    uri: `at://${MOCK_USER.did}/garden.cairn.interaction/mock-interaction-1`,
    cid: "mock-interaction-cid-1",
    value: {
      $type: "garden.cairn.interaction",
      cairn: MOCK_CAIRNS[0].uri,
      content: { text: "Peace and clarity" },
      createdAt: yesterday,
    },
  },
  {
    uri: `at://${MOCK_USER.did}/garden.cairn.interaction/mock-interaction-0`,
    cid: "mock-interaction-cid-0",
    value: {
      $type: "garden.cairn.interaction",
      cairn: MOCK_CAIRNS[1].uri,
      content: { text: "Remembering grandma today" },
      createdAt: lastWeek,
    },
  },
];

export const MOCK_VISITORS: VisitorRecord[] = [
  {
    uri: `at://${MOCK_USER.did}/garden.cairn.visitor/1`,
    cid: "mock-visitor-cid-1",
    value: {
      $type: "garden.cairn.visitor",
      cairn: MOCK_CAIRNS[0].uri,
      interaction: `at://did:plc:visitor-1/garden.cairn.interaction/1`,
      visitor: { handle: "wanderer.bsky.social" },
      contentPreview: "Seeking guidance",
      visitedAt: now,
    },
  },
  {
    uri: `at://${MOCK_USER.did}/garden.cairn.visitor/2`,
    cid: "mock-visitor-cid-2",
    value: {
      $type: "garden.cairn.visitor",
      cairn: MOCK_CAIRNS[0].uri,
      interaction: `at://did:plc:visitor-2/garden.cairn.interaction/1`,
      visitor: { handle: "seeker.bsky.social" },
      contentPreview: "Thank you for this space",
      visitedAt: yesterday,
    },
  },
];

export function isMockMode(): boolean {
  return process.env.MOCK_MODE === "true" || process.env.NODE_ENV === "development";
}
