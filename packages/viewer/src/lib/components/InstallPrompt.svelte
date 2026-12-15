<script lang="ts">
	import { onMount } from 'svelte';

	interface BeforeInstallPromptEvent extends Event {
		prompt: () => Promise<void>;
		userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
	}

	const DISMISSED_KEY = 'cairn_install_dismissed';

	let deferredPrompt = $state<BeforeInstallPromptEvent | null>(null);
	let showIOSPrompt = $state(false);
	let dismissed = $state(false);

	onMount(() => {
		try {
			if (localStorage.getItem(DISMISSED_KEY)) return;
		} catch {
			return;
		}

		const isIOSDevice = /iPad|iPhone|iPod/.test(navigator.userAgent);
		const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
		if (isIOSDevice && !isStandalone) {
			showIOSPrompt = true;
		}

		const handler = (e: Event) => {
			e.preventDefault();
			deferredPrompt = e as BeforeInstallPromptEvent;
		};

		window.addEventListener('beforeinstallprompt', handler);
		return () => {
			window.removeEventListener('beforeinstallprompt', handler);
		};
	});

	let isIOS = $derived(showIOSPrompt && !deferredPrompt);
	let visible = $derived(!dismissed && (Boolean(deferredPrompt) || showIOSPrompt));

	async function handleInstall() {
		if (!deferredPrompt) return;
		await deferredPrompt.prompt();
		await deferredPrompt.userChoice;
		deferredPrompt = null;
	}

	function handleDismiss() {
		dismissed = true;
		deferredPrompt = null;
		try {
			localStorage.setItem(DISMISSED_KEY, 'true');
		} catch {
			// Ignore storage errors
		}
	}
</script>

{#if visible}
	<div class="banner" role="region" aria-label="Install Cairn">
		<div class="content">
			<p class="message">
				{#if isIOS}
					Install Cairn: tap Share, then &ldquo;Add to Home Screen&rdquo;
				{:else}
					Install Cairn for quick access
				{/if}
			</p>
			<div class="actions">
				{#if !isIOS}
					<button type="button" class="installBtn" onclick={handleInstall}>Install</button>
				{/if}
				<button type="button" class="dismissBtn" onclick={handleDismiss}>
					{isIOS ? 'Got it' : 'Not now'}
				</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.banner {
		position: fixed;
		bottom: var(--space-4);
		left: var(--space-4);
		right: var(--space-4);
		max-width: 28rem;
		margin: 0 auto;
		padding: var(--space-4);
		background: var(--color-bg-subtle);
		color: var(--color-text);
		border: 1px solid var(--color-bg-deep);
		z-index: 1000;
	}

	.content {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.message {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-text);
	}

	.actions {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.installBtn {
		padding: var(--space-2) var(--space-4);
		background: var(--color-accent);
		color: var(--color-bg);
		border: 1px solid var(--color-accent);
		font-family: var(--font-mono);
		cursor: pointer;
		font-size: var(--text-xs);
		letter-spacing: 0.03em;
	}

	.dismissBtn {
		padding: var(--space-2) var(--space-4);
		background: transparent;
		color: var(--color-text-muted);
		border: 1px solid var(--color-text-subtle);
		font-family: var(--font-mono);
		cursor: pointer;
		font-size: var(--text-xs);
		letter-spacing: 0.03em;
	}
</style>
