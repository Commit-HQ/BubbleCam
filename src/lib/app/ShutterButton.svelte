<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import type { Messages } from '#lib/i18n/index.ts';
	import type { Studio } from '#lib/studio/studio.svelte.ts';
	import Glyph from './Glyph.svelte';

	// The big button: red to take a picture, a camera to go back to it from a picture being looked at, and a square
	// for what a press ends, a countdown or a sound being recorded. After each picture the red shrinks and grows
	// back, for as long as the shutter rests, so a child sees when it's ready for the next one. When the shutter
	// presses itself, the red wears an eye or an ear. With the self-timer on, a small button on the big one's
	// shoulder makes it count down again after each picture, until the big one is pressed.
	let {
		studio,
		t,
		size,
		nudge = false
	}: {
		studio: Studio;
		t: Messages['app']['studio'];
		/** How wide it is, in pixels. */
		size: number;
		/** Whether it calls for a press, as before the first picture. */
		nudge?: boolean;
	} = $props();

	const kind = $derived(
		studio.taking || (studio.mode === 'live' && studio.counting)
			? 'stop'
			: studio.mode === 'live'
				? 'shoot'
				: 'camera'
	);
	const label = $derived(
		studio.taking
			? t.finishRecording
			: kind === 'stop'
				? t.stopTimer
				: kind === 'shoot'
					? t.shutter
					: t.camera
	);

	/** Whether the shutter is resting from a picture just taken. */
	let resting = $state(false);
	$effect(() => {
		if (!studio.shots || !studio.rest) return;
		resting = true;
		const timer = setTimeout(() => (resting = false), studio.rest);
		return () => clearTimeout(timer);
	});
</script>

<div class="relative grid shrink-0" style:--size="{size}px">
	<button
		type="button"
		class="shutter {nudge ? 'nudge' : ''}"
		aria-label={label}
		disabled={studio.mode === 'live' && (studio.camera !== 'on' || !studio.loaded)}
		onclick={() => studio.press()}
	>
		{#if kind === 'stop'}
			<span class="square"></span>
		{:else if kind === 'shoot'}
			{#key studio.shots}
				<span
					class="red {resting ? 'rest' : ''}"
					style:animation-duration={resting ? `${studio.rest}ms` : undefined}
				>
					<span class="shine"></span>
					{#if studio.trigger !== 'off'}
						<Icon name={studio.trigger === 'still' ? 'eye' : 'ear'} class="size-1/2" />
					{/if}
				</span>
			{/key}
		{:else}
			<span class="camera"><Glyph name="camera" /></span>
		{/if}
	</button>
	{#if studio.timer > 0 && studio.mode === 'live'}
		<button
			type="button"
			class="absolute -top-3 -left-3 grid size-11 place-items-center rounded-full bg-dusk text-white ring-1 ring-white/25 active:scale-90 aria-pressed:bg-sky aria-pressed:text-night"
			aria-label={t.again}
			aria-pressed={studio.again}
			onclick={() => (studio.again = !studio.again)}
		>
			<Icon name="repeat" class="size-5" />
		</button>
	{/if}
</div>

<style>
	.shutter {
		position: relative;
		display: grid;
		place-items: center;
		width: var(--size);
		height: var(--size);
		border: calc(var(--size) * 0.065) solid #fff;
		border-radius: 999px;
		box-shadow: 0 6px 16px rgb(0 0 0 / 0.4);
		transition: scale 0.1s;
	}
	.shutter:active {
		scale: 0.9;
	}
	.shutter:disabled {
		pointer-events: none;
		opacity: 0.4;
	}
	.shutter:focus-visible {
		outline: 3px solid #fff;
		outline-offset: 4px;
	}
	.red,
	.camera {
		position: relative;
		display: grid;
		place-items: center;
		width: calc(var(--size) * 0.77);
		height: calc(var(--size) * 0.77);
		border-radius: 999px;
	}
	.red {
		color: #fff;
		background: var(--color-coral);
		box-shadow: inset 0 -6px 10px rgb(0 0 0 / 0.18);
	}
	.shine {
		position: absolute;
		top: 15%;
		left: 20%;
		width: 20%;
		height: 20%;
		border-radius: 999px;
		background: rgb(255 255 255 / 0.45);
	}
	.camera {
		color: var(--color-night);
		background: #fff;
	}
	.camera :global(svg) {
		width: 58%;
		height: 58%;
	}
	.square {
		width: calc(var(--size) * 0.42);
		height: calc(var(--size) * 0.42);
		border-radius: 26%;
		background: var(--color-coral);
		box-shadow: inset 0 -4px 8px rgb(0 0 0 / 0.18);
	}
	.rest {
		animation-name: rest;
		animation-timing-function: cubic-bezier(0.5, 0, 0.75, 0);
	}
	@keyframes rest {
		from {
			transform: scale(0.45);
			opacity: 0.45;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.nudge::after {
			position: absolute;
			inset: calc(var(--size) * -0.065);
			border: 4px solid var(--color-coral);
			border-radius: 999px;
			content: '';
			animation: ripple 1.8s ease-out infinite;
		}
	}
	@keyframes ripple {
		from {
			opacity: 0.9;
		}
		to {
			transform: scale(1.45);
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		@keyframes rest {
			from {
				opacity: 0.45;
			}
		}
	}
</style>
