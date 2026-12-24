<script lang="ts" module>
	export type Face = 'glass' | 'white' | 'mint' | 'violet' | 'sun' | 'sky' | 'coral';
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';

	// A button like a toy's: a colour of its own, and an edge it sinks into when it's pressed, so a child sees that
	// it can be pressed, and feels that it was. One that leads to another page is a link, and looks the same.
	let {
		label,
		face = 'glass',
		size,
		pressed,
		disabled = false,
		href,
		onclick,
		children
	}: {
		label: string;
		face?: Face;
		/** How wide it is, in pixels. */
		size: number;
		pressed?: boolean;
		disabled?: boolean;
		href?: string;
		onclick: (event: MouseEvent) => void;
		children: Snippet;
	} = $props();
</script>

{#if href}
	<a class="toy {face}" style:--size="{size}px" {href} aria-label={label} {onclick}>
		{@render children()}
	</a>
{:else}
	<button
		type="button"
		class="toy {face}"
		style:--size="{size}px"
		aria-label={label}
		aria-pressed={pressed}
		{disabled}
		{onclick}
	>
		{@render children()}
	</button>
{/if}

<style>
	.toy {
		--face: #3b3870;
		--edge: #211f47;
		--ink: #fff;
		position: relative;
		display: grid;
		flex-shrink: 0;
		place-items: center;
		width: var(--size);
		height: var(--size);
		margin-bottom: 4px;
		border-radius: 999px;
		color: var(--ink);
		background: var(--face);
		box-shadow:
			inset 0 2px 0 rgb(255 255 255 / 0.28),
			0 4px 0 var(--edge),
			0 8px 14px rgb(0 0 0 / 0.35);
		transition:
			translate 0.08s,
			box-shadow 0.08s,
			background-color 0.2s,
			opacity 0.2s;
	}
	/* A finger's reach is a little larger than what it sees, short of the next button's. */
	.toy::after {
		position: absolute;
		inset: -3px;
		border-radius: inherit;
		content: '';
	}
	.toy:active {
		translate: 0 3px;
		box-shadow:
			inset 0 2px 0 rgb(255 255 255 / 0.2),
			0 1px 0 var(--edge),
			0 2px 6px rgb(0 0 0 / 0.35);
	}
	.toy:disabled {
		pointer-events: none;
		opacity: 0.28;
	}
	.toy:focus-visible {
		outline: 3px solid #fff;
		outline-offset: 3px;
	}
	.toy :global(svg) {
		width: 52%;
		height: 52%;
	}
	.white {
		--face: #fff;
		--edge: #b9b5dc;
		--ink: var(--color-night);
	}
	.mint {
		--face: var(--color-mint);
		--edge: #2f9f7b;
		--ink: var(--color-night);
	}
	.violet {
		--face: #8b7fff;
		--edge: #5145d6;
	}
	.sun {
		--face: var(--color-sun);
		--edge: #c98d17;
		--ink: var(--color-night);
	}
	.sky {
		--face: var(--color-sky);
		--edge: #1b7fc0;
		--ink: var(--color-night);
	}
	.coral {
		--face: var(--color-coral);
		--edge: #b32f3a;
	}
</style>
