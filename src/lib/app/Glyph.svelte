<script lang="ts" module>
	export type GlyphName = 'play' | 'pause' | 'camera' | 'ghost' | 'asleep' | 'carry' | 'hand';
</script>

<script lang="ts">
	// Solid pictures for the buttons a child uses the most: a filled shape reads sooner than an outline
	// (Icon.svelte), from across the table too.
	let { name }: { name: GlyphName } = $props();
</script>

<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
	{#if name === 'play'}
		<path d="M7 4.6c0-1.6 1.7-2.5 3-1.7l11 7.3c1.2.8 1.2 2.7 0 3.5l-11 7.3c-1.3.9-3-.1-3-1.7z" />
	{:else if name === 'pause'}
		<rect x="5" y="3.5" width="5" height="17" rx="2" /><rect
			x="14"
			y="3.5"
			width="5"
			height="17"
			rx="2"
		/>
	{:else if name === 'camera'}
		<path
			fill-rule="evenodd"
			d="M8.7 4.2 7.4 6.3H4.6A2.6 2.6 0 0 0 2 8.9v8.5A2.6 2.6 0 0 0 4.6 20h14.8a2.6 2.6 0 0 0 2.6-2.6V8.9a2.6 2.6 0 0 0-2.6-2.6h-2.8l-1.3-2.1A2.5 2.5 0 0 0 13.2 3h-2.4a2.5 2.5 0 0 0-2.1 1.2zM12 8.4a4.7 4.7 0 1 1 0 9.4 4.7 4.7 0 0 1 0-9.4zm0 2.1a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2z"
		/>
	{:else if name === 'ghost' || name === 'asleep'}
		<path
			d="M12 2a8 8 0 0 0-8 8v10.6a1.4 1.4 0 0 0 2.4 1l1.1-1.1a1.6 1.6 0 0 1 2.3 0l1.1 1a1.6 1.6 0 0 0 2.2 0l1.1-1a1.6 1.6 0 0 1 2.3 0l1.1 1.1a1.4 1.4 0 0 0 2.4-1V10a8 8 0 0 0-8-8z"
		/>
		{#if name === 'ghost'}
			<g class="eyes" fill="var(--color-night)">
				<ellipse cx="9.2" cy="10.5" rx="1.5" ry="2" /><ellipse
					cx="14.8"
					cy="10.5"
					rx="1.5"
					ry="2"
				/>
			</g>
		{:else}
			<path
				d="M7.7 11q1.5 1.3 3 0M13.3 11q1.5 1.3 3 0"
				fill="none"
				stroke="var(--color-night)"
				stroke-width="1.3"
				stroke-linecap="round"
			/>
		{/if}
	{:else if name === 'carry'}
		<rect x="7.6" y="4.2" width="8.8" height="15.6" rx="2.2" />
		<path
			d="M4.9 8.9v6.2c0 .7-.8 1-1.3.6L.6 12.6a.9.9 0 0 1 0-1.2l3-3.1c.5-.4 1.3-.1 1.3.6zM19.1 8.9v6.2c0 .7.8 1 1.3.6l3-3.1a.9.9 0 0 0 0-1.2l-3-3.1c-.5-.4-1.3-.1-1.3.6z"
		/>
	{:else}
		<path
			d="M9 2.5a2 2 0 0 1 2 2V10l6.3 1.3a3 3 0 0 1 2.4 3.2l-.5 4.2A3.7 3.7 0 0 1 15.5 22h-3.7a4 4 0 0 1-3-1.3l-4.6-5a1.7 1.7 0 0 1 2.3-2.4L7 13.7V4.5a2 2 0 0 1 2-2z"
		/>
	{/if}
</svg>

<style>
	/* The ghost blinks now and then: it's awake. */
	@media (prefers-reduced-motion: no-preference) {
		.eyes {
			transform-origin: 12px 10.5px;
			animation: blink 4.2s infinite;
		}
	}
	@keyframes blink {
		0%,
		94%,
		100% {
			transform: scaleY(1);
		}
		97% {
			transform: scaleY(0.1);
		}
	}
</style>
