import type {
	CairnVisibility,
	CharmConfig,
	ModerationConfig,
	ThemeConfig,
	TokenConfig
} from '@cairn-garden/sdk';

export type StarterTemplateId = 'memorial' | 'sanctuary' | 'waystone' | 'offering' | 'circle';

export interface StarterTemplate {
	id: StarterTemplateId;
	name: string;
	tagline: string;
	description: string;
	symbol: string;
	defaults: {
		tags: string[];
		visibility: CairnVisibility;
		allowPrivateTokens: boolean;
		moderation: ModerationConfig;
		tokenConfig: TokenConfig;
		charmConfig: CharmConfig;
		theme: ThemeConfig;
	};
}

export const STARTER_TEMPLATES: StarterTemplate[] = [
	{
		id: 'memorial',
		name: 'Memorial',
		tagline: 'A warm place to remember someone or something cherished.',
		description:
			'Hearth palette, candlelight tokens, reviewed guestbook, and a gentle reflection prompt.',
		symbol: '🕯️',
		defaults: {
			tags: ['memorial', 'remembrance'],
			visibility: 'public',
			allowPrivateTokens: false,
			moderation: { mode: 'review' },
			tokenConfig: {
				defaultSymbol: 'candle',
				allowText: true,
				allowImage: false,
				allowLink: false,
				visitorChoosesSymbol: true,
				prompt: 'Share a memory, a name, or light a quiet candle.'
			},
			charmConfig: {
				enabled: false,
				trigger: 'on-visit'
			},
			theme: {
				preset: 'hearth',
				fontFamily: 'serif'
			}
		}
	},
	{
		id: 'sanctuary',
		name: 'Sanctuary',
		tagline: 'A quiet refuge with private tokens for the keeper.',
		description:
			'Moss & Stone palette, stone tokens, raiser-only private tokens enabled, and a carrying charm.',
		symbol: '🪨',
		defaults: {
			tags: ['contemplative', 'sanctuary'],
			visibility: 'public',
			allowPrivateTokens: true,
			moderation: { mode: 'review' },
			tokenConfig: {
				defaultSymbol: 'stone',
				allowText: true,
				allowImage: false,
				allowLink: false,
				visitorChoosesSymbol: true,
				prompt: 'Rest here a moment. Leave a stone or a private note for the keeper.'
			},
			charmConfig: {
				enabled: true,
				trigger: 'on-visit',
				text: 'Walk gently; you are welcome back anytime.',
				symbol: '🌿'
			},
			theme: {
				preset: 'trail-dark',
				fontFamily: 'mono'
			}
		}
	},
	{
		id: 'waystone',
		name: 'Waystone',
		tagline: 'An open trail marker for passersby to sign.',
		description:
			'Forest palette, leaf tokens, open moderation, and a welcoming trail prompt.',
		symbol: '🍃',
		defaults: {
			tags: ['trail', 'landmark'],
			visibility: 'public',
			allowPrivateTokens: false,
			moderation: { mode: 'open' },
			tokenConfig: {
				defaultSymbol: 'leaf',
				allowText: true,
				allowImage: false,
				allowLink: false,
				visitorChoosesSymbol: true,
				prompt: 'You passed this way. Leave a leaf or note where the trail leads next.'
			},
			charmConfig: {
				enabled: false,
				trigger: 'on-visit'
			},
			theme: {
				preset: 'forest',
				fontFamily: 'serif'
			}
		}
	},
	{
		id: 'offering',
		name: 'Offering',
		tagline: 'A twilight shrine for gratitude, photos, and small gifts.',
		description:
			'Twilight palette, flower tokens, image uploads enabled, and a charm granted upon leaving a token.',
		symbol: '🌸',
		defaults: {
			tags: ['gratitude', 'offering'],
			visibility: 'public',
			allowPrivateTokens: false,
			moderation: { mode: 'review' },
			tokenConfig: {
				defaultSymbol: 'flower',
				allowText: true,
				allowImage: true,
				allowLink: false,
				visitorChoosesSymbol: true,
				prompt: 'Offer a small gratitude, a flower, or an image worth keeping.'
			},
			charmConfig: {
				enabled: true,
				trigger: 'on-token',
				text: 'Carry a quiet piece of this offering with you.',
				symbol: '✦'
			},
			theme: {
				preset: 'twilight',
				fontFamily: 'serif'
			}
		}
	},
	{
		id: 'circle',
		name: 'Circle Shrine',
		tagline: 'An invite-only ATProto Space for family or close friends.',
		description:
			'Quiet Light palette, private Circle visibility, private tokens enabled, accessible only to invited DIDs.',
		symbol: '⭕',
		defaults: {
			tags: ['circle', 'private'],
			visibility: 'private',
			allowPrivateTokens: true,
			moderation: { mode: 'open' },
			tokenConfig: {
				defaultSymbol: 'stone',
				allowText: true,
				allowImage: true,
				allowLink: true,
				visitorChoosesSymbol: true,
				prompt: 'Share something with the circle.'
			},
			charmConfig: {
				enabled: false,
				trigger: 'on-visit'
			},
			theme: {
				preset: 'quiet-light',
				fontFamily: 'sans'
			}
		}
	}
];

export function getStarterTemplate(id: string): StarterTemplate | undefined {
	return STARTER_TEMPLATES.find((t) => t.id === id);
}
