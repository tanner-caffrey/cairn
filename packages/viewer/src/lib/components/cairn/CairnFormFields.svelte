<script module lang="ts">
	import type {
		BlobRef,
		CairnDefinition,
		CairnVisibility,
		CharmConfig,
		ThemeConfig
	} from '@cairn-garden/sdk';
	import { PRESET_THEMES, type ThemePreset } from '$lib/themes';
	import type { StarterTemplate } from '$lib/starter-templates';

	export interface CairnFormState {
		// Basics
		name: string;
		title: string;
		description: string;
		imagery: BlobRef | null;
		imageAlt: string;

		// Tags
		tags: string[];

		// Visibility & Spaces
		visibility: CairnVisibility;
		allowPrivateTokens: boolean;
		initialMembersText: string;

		// Moderation
		moderationMode: 'review' | 'open';

		// Tokens
		defaultSymbol: string;
		visitorChoosesSymbol: boolean;
		allowText: boolean;
		allowImage: boolean;
		allowLink: boolean;
		tokenPrompt: string;

		// Charm
		charmEnabled: boolean;
		charmTrigger: NonNullable<CharmConfig['trigger']>;
		charmText: string;
		charmSymbol: string;

		// Theme
		themePreset: ThemePreset;
		customizeColors: boolean;
		backgroundColor: string;
		textColor: string;
		accentColor: string;
		fontFamily: NonNullable<ThemeConfig['fontFamily']>;
	}

	export function createInitialCairnFormState(cairn?: CairnDefinition): CairnFormState {
		const presetKey: ThemePreset =
			cairn?.theme?.preset && cairn.theme.preset in PRESET_THEMES
				? (cairn.theme.preset as ThemePreset)
				: 'trail-dark';
		const presetTheme = PRESET_THEMES[presetKey];

		const hasCustomColors = Boolean(
			cairn?.theme?.backgroundColor ||
				cairn?.theme?.textColor ||
				cairn?.theme?.accentColor
		);

		return {
			name: cairn?.name || '',
			title: cairn?.title || '',
			description: cairn?.description || '',
			imagery: cairn?.imagery ?? null,
			imageAlt: cairn?.imageAlt || '',

			tags: cairn?.tags ? [...cairn.tags] : [],

			visibility:
				cairn?.visibility === 'private' || cairn?.visibility === 'unlisted'
					? cairn.visibility
					: 'public',
			allowPrivateTokens: cairn?.allowPrivateTokens ?? false,
			initialMembersText: '',

			moderationMode: cairn?.moderation?.mode === 'open' ? 'open' : 'review',

			defaultSymbol: cairn?.tokenConfig?.defaultSymbol || 'stone',
			visitorChoosesSymbol: cairn?.tokenConfig?.visitorChoosesSymbol !== false,
			allowText: cairn?.tokenConfig?.allowText !== false,
			allowImage: cairn?.tokenConfig?.allowImage === true,
			allowLink: cairn?.tokenConfig?.allowLink === true,
			tokenPrompt: cairn?.tokenConfig?.prompt || '',

			charmEnabled: cairn?.charmConfig?.enabled ?? false,
			charmTrigger: cairn?.charmConfig?.trigger || 'on-visit',
			charmText: cairn?.charmConfig?.text || '',
			charmSymbol: cairn?.charmConfig?.symbol || '✦',

			themePreset: presetKey,
			customizeColors: hasCustomColors,
			backgroundColor: cairn?.theme?.backgroundColor || presetTheme.backgroundColor,
			textColor: cairn?.theme?.textColor || presetTheme.textColor,
			accentColor: cairn?.theme?.accentColor || presetTheme.accentColor,
			fontFamily: cairn?.theme?.fontFamily || presetTheme.fontFamily
		};
	}

	export function applyStarterTemplateToState(
		prev: CairnFormState,
		template: StarterTemplate
	): CairnFormState {
		const d = template.defaults;
		const presetKey: ThemePreset =
			d.theme.preset && d.theme.preset in PRESET_THEMES
				? (d.theme.preset as ThemePreset)
				: 'trail-dark';
		const presetTheme = PRESET_THEMES[presetKey];

		return {
			...prev,
			tags: [...d.tags],
			visibility: d.visibility,
			allowPrivateTokens: d.allowPrivateTokens,
			moderationMode: d.moderation.mode === 'open' ? 'open' : 'review',
			defaultSymbol: d.tokenConfig.defaultSymbol || 'stone',
			visitorChoosesSymbol: d.tokenConfig.visitorChoosesSymbol !== false,
			allowText: d.tokenConfig.allowText !== false,
			allowImage: d.tokenConfig.allowImage === true,
			allowLink: d.tokenConfig.allowLink === true,
			tokenPrompt: d.tokenConfig.prompt || '',
			charmEnabled: d.charmConfig.enabled ?? false,
			charmTrigger: d.charmConfig.trigger || 'on-visit',
			charmText: d.charmConfig.text || '',
			charmSymbol: d.charmConfig.symbol || '✦',
			themePreset: presetKey,
			customizeColors: false,
			backgroundColor: presetTheme.backgroundColor,
			textColor: presetTheme.textColor,
			accentColor: presetTheme.accentColor,
			fontFamily: d.theme.fontFamily || presetTheme.fontFamily
		};
	}

	export function parseInitialMembers(raw: string): string[] {
		return Array.from(
			new Set(
				raw
					.split(/[\n,\s]+/)
					.map((s) => s.trim().replace(/^@/, ''))
					.filter(Boolean)
			)
		);
	}

	export function buildCairnPayload(state: CairnFormState) {
		const theme: ThemeConfig = {
			preset: state.themePreset,
			fontFamily: state.fontFamily,
			...(state.customizeColors
				? {
						backgroundColor: state.backgroundColor.trim() || undefined,
						textColor: state.textColor.trim() || undefined,
						accentColor: state.accentColor.trim() || undefined
					}
				: {})
		};

		return {
			title: state.title.trim(),
			description: state.description.trim() || undefined,
			imagery: state.imagery,
			imageAlt: state.imagery ? state.imageAlt.trim() || null : null,
			tags: state.tags,
			visibility: state.visibility,
			allowPrivateTokens: state.allowPrivateTokens,
			moderation: { mode: state.moderationMode },
			tokenConfig: {
				defaultSymbol: state.defaultSymbol,
				visitorChoosesSymbol: state.visitorChoosesSymbol,
				allowText: state.allowText,
				allowImage: state.allowImage,
				allowLink: state.allowLink,
				prompt: state.tokenPrompt.trim() || undefined
			},
			charmConfig: {
				enabled: state.charmEnabled,
				trigger: state.charmTrigger,
				text: state.charmText.trim() || undefined,
				symbol: state.charmSymbol.trim() || undefined
			},
			theme
		};
	}
</script>

<script lang="ts">
	import Button from '$lib/components/ui/Button.svelte';
	import Input from '$lib/components/ui/Input.svelte';
	import TextArea from '$lib/components/ui/TextArea.svelte';
	import Tag from '$lib/components/ui/Tag.svelte';
	import ImageUpload from '$lib/components/ImageUpload.svelte';
	import { FONT_STACKS, PRESET_METADATA } from '$lib/themes';

	interface Props {
		mode: 'raise' | 'settings';
		state: CairnFormState;
		disabled?: boolean;
		spacesSupported?: boolean;
		existingImageUrl?: string | null;
	}

	let {
		mode,
		state: formState = $bindable(),
		disabled = false,
		spacesSupported = false,
		existingImageUrl = null
	}: Props = $props();

	const SUGGESTED_TAGS = [
		'memorial',
		'landmark',
		'contemplative',
		'personal',
		'silly',
		'sacred'
	];

	const TOKEN_SYMBOLS = [
		{ value: 'stone', label: 'Stone', icon: '●' },
		{ value: 'flower', label: 'Flower', icon: '✿' },
		{ value: 'candle', label: 'Candle', icon: '◉' },
		{ value: 'leaf', label: 'Leaf', icon: '❧' }
	] as const;

	const CHARM_TRIGGERS: Array<{
		value: NonNullable<CharmConfig['trigger']>;
		label: string;
		description: string;
	}> = [
		{ value: 'on-visit', label: 'On visit', description: 'When someone visits' },
		{ value: 'on-token', label: 'On token', description: 'When leaving a token' },
		{ value: 'on-either', label: 'Either', description: 'On visit or token' }
	];

	const FONT_OPTIONS: Array<{
		value: NonNullable<ThemeConfig['fontFamily']>;
		label: string;
		description: string;
	}> = [
		{ value: 'sans', label: 'Sans', description: 'Clean sans-serif' },
		{ value: 'serif', label: 'Serif', description: 'Warm editorial serif' },
		{ value: 'mono', label: 'Mono', description: 'Quiet trail monospace' }
	];

	const PRESET_KEYS: ThemePreset[] = [
		'trail-dark',
		'hearth',
		'quiet-light',
		'twilight',
		'forest'
	];

	let customTagInput = $state('');
	let nameManuallyEdited = $state(false);

	const previewBg = $derived(
		formState.customizeColors
			? formState.backgroundColor
			: PRESET_THEMES[formState.themePreset].backgroundColor
	);
	const previewText = $derived(
		formState.customizeColors
			? formState.textColor
			: PRESET_THEMES[formState.themePreset].textColor
	);
	const previewAccent = $derived(
		formState.customizeColors
			? formState.accentColor
			: PRESET_THEMES[formState.themePreset].accentColor
	);
	const previewFont = $derived(FONT_STACKS[formState.fontFamily]);

	function slugify(value: string): string {
		return value
			.toLowerCase()
			.trim()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 64);
	}

	function handleTitleInput() {
		if (mode === 'raise' && !nameManuallyEdited) {
			formState.name = slugify(formState.title);
		}
	}

	function toggleTag(tag: string) {
		if (formState.tags.includes(tag)) {
			formState.tags = formState.tags.filter((t) => t !== tag);
		} else if (formState.tags.length < 10) {
			formState.tags = [...formState.tags, tag];
		}
	}

	function addCustomTag() {
		const cleaned = customTagInput
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9-]/g, '');
		if (!cleaned) return;
		if (!formState.tags.includes(cleaned) && formState.tags.length < 10) {
			formState.tags = [...formState.tags, cleaned];
		}
		customTagInput = '';
	}

	function selectPreset(preset: ThemePreset) {
		const resolved = PRESET_THEMES[preset];
		formState.themePreset = preset;
		formState.fontFamily = resolved.fontFamily;
		if (!formState.customizeColors) {
			formState.backgroundColor = resolved.backgroundColor;
			formState.textColor = resolved.textColor;
			formState.accentColor = resolved.accentColor;
		}
	}
</script>

<div class="fields-root">
	<!-- 1. Basics -->
	<section class="section">
		<h2 class="section-title">Basics</h2>

		<Input
			label="Title"
			bind:value={formState.title}
			placeholder="e.g. Forest Shrine, Memory Well"
			required
			maxlength={200}
			oninput={handleTitleInput}
			{disabled}
		/>

		{#if mode === 'raise'}
			<Input
				label="URL slug"
				bind:value={formState.name}
				placeholder="forest-shrine"
				hint="Lowercase letters, numbers, and hyphens — forms /c/your-handle/slug"
				required
				maxlength={64}
				oninput={() => {
					nameManuallyEdited = true;
				}}
				{disabled}
			/>
		{:else}
			<div class="readonly-field">
				<span class="field-label">URL slug</span>
				<code class="slug-code">/{formState.name}</code>
			</div>
		{/if}

		<TextArea
			label="Description (optional)"
			bind:value={formState.description}
			placeholder="What is this cairn for? Share a note or intention for visitors..."
			rows={4}
			maxlength={3000}
			{disabled}
		/>

		<div class="field-group">
			<span class="field-label">Imagery (optional)</span>
			<ImageUpload
				currentBlob={formState.imagery}
				existingPreviewUrl={existingImageUrl}
				onupload={(blob) => {
					formState.imagery = blob;
				}}
				onremove={() => {
					formState.imagery = null;
					formState.imageAlt = '';
				}}
				{disabled}
			/>
		</div>

		{#if formState.imagery}
			<Input
				label="Image alt text (optional)"
				bind:value={formState.imageAlt}
				placeholder="Describe the image for screen readers..."
				maxlength={500}
				{disabled}
			/>
		{/if}
	</section>

	<!-- 2. Tags -->
	<section class="section">
		<h2 class="section-title">Tags</h2>
		<p class="section-hint">Optional words that describe this place (up to 10).</p>

		<div class="tag-grid">
			{#each SUGGESTED_TAGS as tag (tag)}
				<Tag
					label={tag}
					active={formState.tags.includes(tag)}
					onclick={() => !disabled && toggleTag(tag)}
				/>
			{/each}
		</div>

		{#if formState.tags.some((t) => !SUGGESTED_TAGS.includes(t))}
			<div class="tag-grid">
				{#each formState.tags.filter((t) => !SUGGESTED_TAGS.includes(t)) as tag (tag)}
					<Tag
						label={tag}
						active
						removable
						onremove={() => !disabled && toggleTag(tag)}
					/>
				{/each}
			</div>
		{/if}

		<div class="custom-tag-row">
			<div class="custom-tag-input">
				<Input
					bind:value={customTagInput}
					placeholder="Add a custom tag..."
					maxlength={32}
					{disabled}
				/>
			</div>
			<Button
				type="button"
				variant="secondary"
				size="sm"
				disabled={disabled || !customTagInput.trim() || formState.tags.length >= 10}
				onclick={addCustomTag}
			>
				Add tag
			</Button>
		</div>
	</section>

	<!-- 3. Visibility & Spaces -->
	<section class="section">
		<h2 class="section-title">Visibility &amp; Privacy</h2>

		<div class="option-grid three-col">
			<button
				type="button"
				class="option-card"
				class:option-card-active={formState.visibility === 'public'}
				disabled={disabled}
				onclick={() => (formState.visibility = 'public')}
			>
				<span class="option-title">Public</span>
				<span class="option-desc">Discoverable on the Trail and open to any visitor.</span>
			</button>

			<button
				type="button"
				class="option-card"
				class:option-card-active={formState.visibility === 'unlisted'}
				disabled={disabled}
				onclick={() => (formState.visibility = 'unlisted')}
			>
				<span class="option-title">Unlisted</span>
				<span class="option-desc">Hidden from discovery; reachable via link, QR, or NFC.</span>
			</button>

			<button
				type="button"
				class="option-card"
				class:option-card-active={formState.visibility === 'private'}
				disabled={disabled || (mode === 'raise' && !spacesSupported)}
				onclick={() => (formState.visibility = 'private')}
			>
				<span class="option-title">Circle (Private)</span>
				<span class="option-desc">
					Invite-only ATProto Space for selected DIDs &amp; handles.
				</span>
			</button>
		</div>

		{#if !spacesSupported}
			<p class="spaces-note">
				Your PDS does not advertise ATProto Spaces yet — private Circle cairns and
				raiser-only private token Spaces require a Spaces-capable PDS.
			</p>
		{/if}

		{#if mode === 'raise' && formState.visibility === 'private'}
			<TextArea
				label="Initial Circle members (optional)"
				bind:value={formState.initialMembersText}
				placeholder="Enter handles or DIDs separated by commas or new lines (e.g. fern.bsky.social, did:plc:...)"
				hint="You can also invite or remove Circle members anytime in Settings."
				rows={3}
				{disabled}
			/>
		{/if}

		<label class="checkbox-row">
			<input
				type="checkbox"
				bind:checked={formState.allowPrivateTokens}
				disabled={disabled}
			/>
			<span>
				<strong>Allow private notes for raiser&apos;s eyes only</strong>
				<span class="checkbox-sub">
					Lets visitors leave private tokens in a dedicated Space readable only by you and
					the note&apos;s author.
				</span>
			</span>
		</label>
	</section>

	<!-- 4. Moderation -->
	<section class="section">
		<h2 class="section-title">Token Moderation</h2>

		<div class="option-grid two-col">
			<button
				type="button"
				class="option-card"
				class:option-card-active={formState.moderationMode === 'review'}
				disabled={disabled}
				onclick={() => (formState.moderationMode = 'review')}
			>
				<span class="option-title">Review first (recommended)</span>
				<span class="option-desc">
					New tokens await your approval before appearing publicly.
				</span>
			</button>

			<button
				type="button"
				class="option-card"
				class:option-card-active={formState.moderationMode === 'open'}
				disabled={disabled}
				onclick={() => (formState.moderationMode = 'open')}
			>
				<span class="option-title">Open</span>
				<span class="option-desc">
					Tokens appear immediately; you can hide any token anytime.
				</span>
			</button>
		</div>
	</section>

	<!-- 5. Tokens -->
	<section class="section">
		<h2 class="section-title">Tokens</h2>

		<div class="field-group">
			<span class="field-label">Default symbol</span>
			<div class="symbol-grid">
				{#each TOKEN_SYMBOLS as sym (sym.value)}
					<button
						type="button"
						class="symbol-card"
						class:symbol-card-active={formState.defaultSymbol === sym.value}
						disabled={disabled}
						onclick={() => (formState.defaultSymbol = sym.value)}
					>
						<span aria-hidden="true">{sym.icon}</span>
						<span>{sym.label}</span>
					</button>
				{/each}
			</div>
		</div>

		<div class="checkbox-stack">
			<label class="checkbox-row">
				<input
					type="checkbox"
					bind:checked={formState.visitorChoosesSymbol}
					disabled={disabled}
				/>
				<span>Let visitors choose their own symbol (stone, flower, candle, leaf)</span>
			</label>

			<label class="checkbox-row">
				<input type="checkbox" bind:checked={formState.allowText} disabled={disabled} />
				<span>Allow text notes</span>
			</label>

			<label class="checkbox-row">
				<input type="checkbox" bind:checked={formState.allowImage} disabled={disabled} />
				<span>Allow image tokens (opt-in)</span>
			</label>

			<label class="checkbox-row">
				<input type="checkbox" bind:checked={formState.allowLink} disabled={disabled} />
				<span>Allow HTTPS link tokens (opt-in)</span>
			</label>
		</div>

		<Input
			label="Token prompt (optional)"
			bind:value={formState.tokenPrompt}
			placeholder="e.g. Leave a memory, a small gratitude, or a stone..."
			maxlength={300}
			{disabled}
		/>
	</section>

	<!-- 6. Charm -->
	<section class="section">
		<h2 class="section-title">Charm</h2>
		<p class="section-hint">
			A quiet keepsake visitors can carry with them after visiting or leaving a token.
		</p>

		<label class="checkbox-row">
			<input type="checkbox" bind:checked={formState.charmEnabled} disabled={disabled} />
			<span>Offer a charm at this cairn</span>
		</label>

		{#if formState.charmEnabled}
			<div class="charm-fields">
				<div class="field-group">
					<span class="field-label">When granted</span>
					<div class="option-grid three-col">
						{#each CHARM_TRIGGERS as trigger (trigger.value)}
							<button
								type="button"
								class="option-card"
								class:option-card-active={formState.charmTrigger === trigger.value}
								disabled={disabled}
								onclick={() => (formState.charmTrigger = trigger.value)}
							>
								<span class="option-title">{trigger.label}</span>
								<span class="option-desc">{trigger.description}</span>
							</button>
						{/each}
					</div>
				</div>

				<div class="charm-row">
					<div class="charm-symbol-col">
						<Input
							label="Symbol"
							bind:value={formState.charmSymbol}
							placeholder="✦"
							maxlength={10}
							{disabled}
						/>
					</div>
					<div class="charm-text-col">
						<Input
							label="Charm text"
							bind:value={formState.charmText}
							placeholder="e.g. May the trail stay clear ahead"
							maxlength={500}
							{disabled}
						/>
					</div>
				</div>
			</div>
		{/if}
	</section>

	<!-- 7. Theme -->
	<section class="section">
		<h2 class="section-title">Theme</h2>

		<div class="preset-grid">
			{#each PRESET_KEYS as presetKey (presetKey)}
				{@const palette = PRESET_THEMES[presetKey]}
				{@const meta = PRESET_METADATA[presetKey]}
				<button
					type="button"
					class="preset-card"
					class:preset-card-active={formState.themePreset === presetKey}
					disabled={disabled}
					onclick={() => selectPreset(presetKey)}
				>
					<span class="swatch-row" aria-hidden="true">
						<span class="swatch" style={`background:${palette.backgroundColor}`}></span>
						<span class="swatch" style={`background:${palette.textColor}`}></span>
						<span class="swatch" style={`background:${palette.accentColor}`}></span>
					</span>
					<span class="option-title">{meta.label}</span>
					<span class="option-desc">{meta.description}</span>
				</button>
			{/each}
		</div>

		<div class="field-group">
			<span class="field-label">Font family</span>
			<div class="option-grid three-col">
				{#each FONT_OPTIONS as font (font.value)}
					<button
						type="button"
						class="option-card"
						class:option-card-active={formState.fontFamily === font.value}
						disabled={disabled}
						onclick={() => (formState.fontFamily = font.value)}
					>
						<span class="option-title">{font.label}</span>
						<span class="option-desc">{font.description}</span>
					</button>
				{/each}
			</div>
		</div>

		<label class="checkbox-row">
			<input type="checkbox" bind:checked={formState.customizeColors} disabled={disabled} />
			<span>Customize hex colors</span>
		</label>

		{#if formState.customizeColors}
			<div class="color-grid">
				<label class="color-field">
					<span class="field-label">Background</span>
					<div class="color-inputs">
						<input
							type="color"
							bind:value={formState.backgroundColor}
							{disabled}
							class="color-picker"
						/>
						<input
							type="text"
							bind:value={formState.backgroundColor}
							{disabled}
							class="hex-input"
							maxlength={7}
						/>
					</div>
				</label>

				<label class="color-field">
					<span class="field-label">Text</span>
					<div class="color-inputs">
						<input
							type="color"
							bind:value={formState.textColor}
							{disabled}
							class="color-picker"
						/>
						<input
							type="text"
							bind:value={formState.textColor}
							{disabled}
							class="hex-input"
							maxlength={7}
						/>
					</div>
				</label>

				<label class="color-field">
					<span class="field-label">Accent</span>
					<div class="color-inputs">
						<input
							type="color"
							bind:value={formState.accentColor}
							{disabled}
							class="color-picker"
						/>
						<input
							type="text"
							bind:value={formState.accentColor}
							{disabled}
							class="hex-input"
							maxlength={7}
						/>
					</div>
				</label>
			</div>
		{/if}

		<!-- Live Theme Preview -->
		<div
			class="theme-preview"
			style={`background-color:${previewBg}; color:${previewText}; border-color:${previewAccent}; font-family:${previewFont};`}
		>
			<p class="preview-eyebrow" style={`color:${previewAccent};`}>Theme preview</p>
			<h3 class="preview-title" style={`color:${previewText};`}>
				{formState.title.trim() || 'Untitled Cairn'}
			</h3>
			<p class="preview-desc" style={`color:${previewText};`}>
				{formState.description.trim() ||
					'A quiet digital waypoint on the Trail, rendered with your chosen palette and type.'}
			</p>
		</div>
	</section>
</div>

<style>
	.fields-root {
		display: flex;
		flex-direction: column;
		gap: var(--space-8);
	}

	.section {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		padding-bottom: var(--space-6);
		border-bottom: 1px solid var(--color-bg-deep);
	}

	.section-title {
		font-size: var(--text-xl);
		color: var(--color-text);
		margin: 0;
	}

	.section-hint {
		margin: calc(-1 * var(--space-2)) 0 0;
		font-size: var(--text-sm);
		color: var(--color-text-muted);
	}

	.field-group {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.field-label {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-muted);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.readonly-field {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.slug-code {
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		color: var(--color-text-muted);
		padding: var(--space-2) var(--space-3);
		background: var(--color-bg-subtle);
		border: 1px solid var(--color-bg-deep);
	}

	.tag-grid {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.custom-tag-row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--space-2);
	}

	.custom-tag-input {
		flex: 1;
		min-width: 12rem;
	}

	.option-grid {
		display: grid;
		gap: var(--space-3);
	}

	.two-col {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}

	.three-col {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}

	@media (max-width: 640px) {
		.two-col,
		.three-col {
			grid-template-columns: 1fr;
		}
	}

	.option-card {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-1);
		padding: var(--space-3);
		text-align: left;
		background: var(--color-bg-subtle);
		border: 1px solid var(--color-bg-deep);
		color: var(--color-text);
		cursor: pointer;
		transition: border-color var(--transition-fast);
	}

	.option-card:hover:not(:disabled) {
		border-color: var(--color-accent);
	}

	.option-card:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.option-card-active {
		border-color: var(--color-accent);
		background: color-mix(in srgb, var(--color-accent) 12%, var(--color-bg-subtle));
	}

	.option-title {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text);
		letter-spacing: 0.02em;
	}

	.option-desc {
		font-size: var(--text-xs);
		color: var(--color-text-muted);
		line-height: 1.4;
	}

	.spaces-note {
		margin: 0;
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-muted);
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--color-bg-deep);
	}

	.checkbox-stack {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.checkbox-row {
		display: flex;
		align-items: flex-start;
		gap: var(--space-2);
		font-size: var(--text-sm);
		color: var(--color-text);
		cursor: pointer;
	}

	.checkbox-row input {
		margin-top: 0.25rem;
		accent-color: var(--color-accent);
	}

	.checkbox-sub {
		display: block;
		font-size: var(--text-xs);
		color: var(--color-text-muted);
		margin-top: var(--space-1);
	}

	.symbol-grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--space-2);
	}

	@media (max-width: 480px) {
		.symbol-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.symbol-card {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		background: var(--color-bg-subtle);
		border: 1px solid var(--color-bg-deep);
		color: var(--color-text-muted);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		cursor: pointer;
	}

	.symbol-card-active {
		color: var(--color-text);
		border-color: var(--color-accent);
		background: color-mix(in srgb, var(--color-accent) 14%, var(--color-bg-subtle));
	}

	.charm-fields {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.charm-row {
		display: grid;
		grid-template-columns: 7rem minmax(0, 1fr);
		gap: var(--space-3);
	}

	@media (max-width: 480px) {
		.charm-row {
			grid-template-columns: 1fr;
		}
	}

	.preset-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
		gap: var(--space-3);
	}

	.preset-card {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-1);
		padding: var(--space-3);
		text-align: left;
		background: var(--color-bg-subtle);
		border: 1px solid var(--color-bg-deep);
		cursor: pointer;
	}

	.preset-card-active {
		border-color: var(--color-accent);
		background: color-mix(in srgb, var(--color-accent) 12%, var(--color-bg-subtle));
	}

	.swatch-row {
		display: flex;
		gap: var(--space-1);
		margin-bottom: var(--space-1);
	}

	.swatch {
		width: 1rem;
		height: 1rem;
		border: 1px solid rgba(255, 255, 255, 0.25);
	}

	.color-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-3);
	}

	@media (max-width: 600px) {
		.color-grid {
			grid-template-columns: 1fr;
		}
	}

	.color-field {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.color-inputs {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.color-picker {
		width: 2.5rem;
		height: 2.25rem;
		padding: 0;
		border: 1px solid var(--color-bg-deep);
		background: transparent;
		cursor: pointer;
	}

	.hex-input {
		flex: 1;
		min-width: 0;
		padding: var(--space-2);
		background: var(--color-bg);
		border: 1px solid var(--color-bg-deep);
		color: var(--color-text);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
	}

	.theme-preview {
		padding: var(--space-6);
		border: 1px solid var(--color-accent);
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.preview-eyebrow {
		margin: 0;
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.preview-title {
		margin: 0;
		font-size: var(--text-xl);
	}

	.preview-desc {
		margin: 0;
		font-size: var(--text-sm);
		opacity: 0.85;
	}
</style>
