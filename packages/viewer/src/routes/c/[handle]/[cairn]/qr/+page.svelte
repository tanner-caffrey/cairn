<script lang="ts">
	import type { PageData } from './$types';
	import NavBar from '$lib/components/ui/NavBar.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import QRDisplay from '$lib/components/QRDisplay.svelte';

	let { data }: { data: PageData } = $props();

	const cairnHref = $derived(
		`/c/${encodeURIComponent(data.handle)}/${encodeURIComponent(data.cairnName)}`
	);
</script>

<svelte:head>
	<title>Share &amp; QR — {data.title} | Cairn</title>
	<meta name="description" content={`QR code and NFC link for ${data.title}`} />
</svelte:head>

<div class="page">
	<NavBar showNav session={data.session} />

	<main class="page-content">
		<div class="qr-wrap">
			<header class="header">
				<span class="meta">SHARE &amp; PHYSICAL LINK</span>
				<h1 class="title">{data.title}</h1>
				<p class="subtitle">
					Print a QR code or write an NFC tag to connect a physical spot to this cairn.
				</p>
			</header>

			<QRDisplay
				shortUrl={data.shortUrl}
				permanentUrl={data.permanentUrl}
				cairnTitle={data.title}
			/>

			<div class="back-row">
				<Button href={cairnHref} variant="ghost">← Back to cairn</Button>
			</div>
		</div>
	</main>
</div>

<style>
	.qr-wrap {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
		padding: var(--space-4) 0 var(--space-12);
	}

	.header {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.title {
		font-size: var(--text-2xl);
		margin: 0;
	}

	.subtitle {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-text-muted);
	}

	.back-row {
		display: flex;
	}
</style>
