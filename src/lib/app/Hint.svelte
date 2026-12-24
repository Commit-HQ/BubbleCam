<script lang="ts">
	import Bear from '#lib/components/Bear.svelte';
	import type { Messages } from '#lib/i18n/index.ts';
	import Glyph from './Glyph.svelte';

	// What to do next, shown rather than told, for a child who can't read: press the red button, then move the toy
	// a little from where its ghost stands. The words are for the grown-up beside them.
	let { step, t }: { step: 'snap' | 'move'; t: Messages['app']['studio'] } = $props();
</script>

<div class="hint flex items-center gap-3 rounded-3xl smoked p-2 pr-4">
	<div class="scene" aria-hidden="true">
		{#if step === 'move'}
			<Bear class="absolute bottom-1 left-1 h-12 w-auto opacity-35" />
			<span class="mover absolute bottom-1 left-1"><Bear class="h-12 w-auto" /></span>
		{:else}
			<Bear class="absolute bottom-1 left-1 h-12 w-auto" />
			<span class="button"></span>
			<span class="hand"><Glyph name="hand" /></span>
		{/if}
	</div>
	<p class="max-w-44 font-display text-[0.95rem] leading-tight font-medium text-balance">
		{step === 'snap' ? t.hint : t.hintNext}
	</p>
</div>

<style>
	.scene {
		position: relative;
		flex-shrink: 0;
		width: 88px;
		height: 56px;
		overflow: hidden;
		border-radius: 16px;
		background: linear-gradient(#efe0c4 62%, #b07c49 62%);
	}
	.button {
		position: absolute;
		right: 10px;
		bottom: 8px;
		width: 28px;
		height: 28px;
		border: 3px solid #fff;
		border-radius: 999px;
		background: var(--color-coral);
		box-shadow: 0 2px 5px rgb(0 0 0 / 0.35);
	}
	.hand {
		position: absolute;
		right: 0;
		bottom: -6px;
		width: 24px;
		height: 24px;
		color: #fff;
		filter: drop-shadow(0 1px 2px rgb(0 0 0 / 0.6));
	}
	@media (prefers-reduced-motion: no-preference) {
		.hint {
			animation: arrive 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
		}
		.hand {
			animation: press 1.6s ease-in-out infinite;
		}
		.button {
			animation: pressed 1.6s ease-in-out infinite;
		}
		.mover {
			animation: move 2.4s ease-in-out infinite;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.mover {
			transform: translateX(30px);
		}
	}
	@keyframes arrive {
		from {
			transform: scale(0.7);
			opacity: 0;
		}
	}
	@keyframes press {
		0%,
		30%,
		75%,
		100% {
			transform: translate(7px, 9px);
		}
		50%,
		58% {
			transform: none;
		}
	}
	@keyframes pressed {
		0%,
		48%,
		66%,
		100% {
			transform: none;
		}
		54%,
		60% {
			transform: scale(0.84);
		}
	}
	@keyframes move {
		0%,
		18% {
			transform: none;
		}
		34% {
			transform: translate(17px, -7px) rotate(6deg);
		}
		50%,
		100% {
			transform: translateX(34px);
		}
	}
</style>
