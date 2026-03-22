import type {
  CairnRecord,
  BlessingRecord,
  HistoryRecord,
  VisitRecord,
  TokenRecord,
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
      title: "Forest Shrine",
      description: "A quiet place among the digital trees. Leave your intentions here.",
      tags: ["contemplative", "sacred"],
      blessingConfig: {
        enabled: true,
        trigger: "on-visit",
        text: "May the forest guide your path",
        symbol: "🌲",
      },
      tokenConfig: {
        defaultSymbol: "leaf",
        allowText: true,
      },
      createdAt: lastWeek,
    },
  },
  {
    uri: `at://${MOCK_USER.did}/garden.cairn.definition/memory-well`,
    cid: "mock-cid-2",
    value: {
      $type: "garden.cairn.definition",
      name: "memory-well",
      title: "Memory Well",
      description: "A place to remember those who have passed. Drop a memory into the well.",
      tags: ["memorial"],
      blessingConfig: {
        enabled: true,
        trigger: "on-token",
        text: "Their light lives on through you",
        symbol: "🕯️",
      },
      tokenConfig: {
        defaultSymbol: "candle",
        allowText: true,
      },
      createdAt: lastWeek,
    },
  },
  {
    uri: `at://${MOCK_USER.did}/garden.cairn.definition/gratitude-altar`,
    cid: "mock-cid-3",
    value: {
      $type: "garden.cairn.definition",
      name: "gratitude-altar",
      title: "Gratitude Altar",
      description: "Leave a token of thanks. What are you grateful for today?",
      tags: ["personal", "contemplative"],
      blessingConfig: {
        enabled: true,
        trigger: "on-either",
        text: "Gratitude multiplies what you have",
        symbol: "🌿",
      },
      tokenConfig: {
        defaultSymbol: "flower",
        allowText: true,
        allowImage: true,
      },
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
    visit: `at://${MOCK_USER.did}/garden.cairn.visit/mock-visit-1`,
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
      content: {
        text: "Their light lives on through you",
        symbol: "🕯️",
      },
      receivedAt: lastWeek,
    },
  },
];

export const MOCK_VISITS: VisitRecord[] = [
  {
    uri: `at://${MOCK_USER.did}/garden.cairn.visit/mock-visit-1`,
    cid: "mock-visit-cid-1",
    value: {
      $type: "garden.cairn.visit",
      cairn: MOCK_CAIRNS[0].uri,
      createdAt: yesterday,
    },
  },
  {
    uri: `at://${MOCK_USER.did}/garden.cairn.visit/mock-visit-0`,
    cid: "mock-visit-cid-0",
    value: {
      $type: "garden.cairn.visit",
      cairn: MOCK_CAIRNS[1].uri,
      createdAt: lastWeek,
    },
  },
];

export const MOCK_TOKENS: TokenRecord[] = [
  {
    uri: `at://${MOCK_USER.did}/garden.cairn.token/mock-token-1`,
    cid: "mock-token-cid-1",
    value: {
      $type: "garden.cairn.token",
      cairn: MOCK_CAIRNS[0].uri,
      visit: MOCK_VISITS[0].uri,
      content: { $type: "text", text: "Peace and clarity" },
      createdAt: yesterday,
    },
  },
  {
    uri: `at://${MOCK_USER.did}/garden.cairn.token/mock-token-0`,
    cid: "mock-token-cid-0",
    value: {
      $type: "garden.cairn.token",
      cairn: MOCK_CAIRNS[1].uri,
      visit: MOCK_VISITS[1].uri,
      content: { $type: "text", text: "Remembering grandma today" },
      createdAt: lastWeek,
    },
  },
];

export function isMockMode(): boolean {
  return process.env.MOCK_MODE === "true" || process.env.NODE_ENV === "development";
}
