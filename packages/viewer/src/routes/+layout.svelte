<script lang="ts">
	import type { Snippet } from 'svelte';
	import '$lib/styles/globals.css';
	import InstallPrompt from '$lib/components/InstallPrompt.svelte';

	let { children }: { children: Snippet } = $props();
</script>

<svelte:head>
	<title>Cairn — Digital Shrines &amp; Landmarks</title>
	<meta
		name="description"
		content="Digital shrines, memorials, and landmarks on the ATProto network."
	/>
</svelte:head>

{@render children()}
<InstallPrompt />
