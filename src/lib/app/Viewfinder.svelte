<script lang="ts">
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fade } from 'svelte/transition';
	import Bear from '#lib/components/Bear.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import type { Messages } from '#lib/i18n/index.ts';
	import type { Rect } from '#lib/studio/geometry.ts';
	import type { Studio } from '#lib/studio/studio.svelte.ts';
	import Hint from './Hint.svelte';

	// The picture: the camera, with the ghost of the last picture over it, or a picture taken earlier, or the film
	// playing. It has the film's shape, and the camera's picture fills it the way a picture is taken (geometry.ts),
	// so the ghost lines up exactly. Zoomed in, the camera's picture is simply shown larger, and a picture keeps the
	// part still in view.
	//
	// No button is ever over it: they're all around it (StudioControls.svelte), and it's told where it goes
	// (arrange.ts). What it says itself, it says at its edges: a hint for the first two pictures in a corner, a glow
	// all around while a sound is recorded, and, while the shutter presses itself, a bar along the bottom that fills
	// as the picture stays still, or jumps with the room's noise and is full at a clap.
	let {
		studio,
		t,
		rect,
		square = false,
		gate
	}: {
		studio: Studio;
		t: Messages['app']['studio'];
		/** Where it is on the screen, once that has been measured. */
		rect: Rect | undefined;
		/** Whether its corners are square, as when it fills the screen. */
		square?: boolean;
		/** Where a picture just taken lands: the reel's gate. */
		gate: Rect | undefined;
	} = $props();

	let frame: HTMLDivElement;
	let video: HTMLVideoElement;
	let ghost: HTMLCanvasElement;
	let screen: HTMLCanvasElement;
	/** Whether the camera is what the picture shows. */
	const live = $derived(studio.mode === 'live' && studio.camera === 'on');
	const problem = $derived(
		studio.camera === 'on' || studio.camera === 'off' || studio.camera === 'starting'
			? undefined
			: t.problems[studio.camera]
	);
	/** Why the microphone couldn't be had, while what it was wanted for would show. */
	const unheard = $derived(
		studio.mode === 'play' ? studio.voiceProblem : live ? studio.triggerProblem : undefined
	);

	onMount(() => studio.attach(video, ghost, screen));

	// The picture is laid out at its new place at once and glides there from its old one, which costs the phone
	// nothing but a transform, whatever plays in it meanwhile.
	let before: Rect | undefined;
	$effect(() => {
		const was = before;
		before = rect;
		if (!was || !rect || prefersReducedMotion.current) return;
		if (Math.abs(was.width - rect.width) < 2 && Math.abs(was.x - rect.x) < 2) return;
		const from = `translate(${was.x - rect.x}px, ${was.y - rect.y}px) scale(${was.width / rect.width}, ${was.height / rect.height})`;
		frame.animate([{ transform: from }, { transform: 'none' }], {
			duration: 380,
			easing: 'cubic-bezier(0.3, 1.1, 0.4, 1)'
		});
	});

	let flown = 0;
	$effect(() => {
		if (studio.shots === flown) return;
		flown = studio.shots;
		requestAnimationFrame(fly);
	});

	/** The picture just taken, which the ghost shows, flies from the camera to the reel. */
	function fly() {
		if (!gate || prefersReducedMotion.current) return;
		const from = frame.getBoundingClientRect();
		const copy = document.createElement('canvas');
		copy.width = 360;
		copy.height = Math.round((360 * ghost.height) / ghost.width);
		copy.getContext('2d')!.drawImage(ghost, 0, 0, copy.width, copy.height);
		copy.className = 'pointer-events-none fixed z-30 origin-top-left rounded-3xl ring-4 ring-white';
		copy.style.left = `${from.x}px`;
		copy.style.top = `${from.y}px`;
		copy.style.width = `${from.width}px`;
		copy.style.height = `${from.height}px`;
		document.body.append(copy);
		const scale = Math.max(gate.width / from.width, gate.height / from.height);
		const x = gate.x + gate.width / 2 - (from.width * scale) / 2 - from.x;
		const y = gate.y + gate.height / 2 - (from.height * scale) / 2 - from.y;
		const landed = `translate(${x}px, ${y}px) scale(${scale})`;
		copy.animate(
			[
				{ transform: 'none', opacity: 1 },
				{ transform: 'translate(0, 0) scale(0.94)', opacity: 1, offset: 0.2 },
				{ transform: landed, opacity: 1, offset: 0.92 },
				{ transform: landed, opacity: 0 }
			],
			{ duration: 480, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' }
		).onfinish = () => copy.remove();
	}
</script>

<div
	bind:this={frame}
	class="absolute isolate origin-top-left overflow-hidden bg-dusk shadow-2xl shadow-black/40 {rect
		? ''
		: 'unmeasured'} {square ? '' : 'rounded-2xl'}"
	style:left={rect && `${rect.x}px`}
	style:top={rect && `${rect.y}px`}
	style:width={rect && `${rect.width}px`}
	style:height={rect && `${rect.height}px`}
>
	<!-- The camera. Muted and inline, as phones require to play it without a tap, and hidden until it plays. -->
	<video
		bind:this={video}
		class="absolute inset-0 size-full object-cover {studio.mirrored
			? '-scale-x-100'
			: ''} {studio.camera === 'on' ? '' : 'invisible'}"
		style:scale={studio.zoom > 1
			? `${studio.mirrored ? -studio.zoom : studio.zoom} ${studio.zoom}`
			: undefined}
		autoplay
		muted
		playsinline
		disablepictureinpicture
	></video>
	<canvas
		bind:this={ghost}
		class="pointer-events-none absolute inset-0 size-full opacity-45 transition-opacity {studio.ghost &&
		studio.mode === 'live' &&
		studio.frames.length
			? ''
			: 'invisible'}"
		style:opacity={studio.advanced ? studio.ghostStrength : undefined}
		aria-hidden="true"
	></canvas>
	<canvas
		bind:this={screen}
		class="absolute inset-0 size-full bg-dusk {studio.mode === 'live' ? 'invisible' : ''}"
		aria-hidden="true"
	></canvas>

	{#if studio.grid && live}
		<!-- Thirds, to keep a toy in its place from one picture to the next. -->
		<svg
			class="pointer-events-none absolute inset-0 size-full text-white/60"
			viewBox="0 0 3 3"
			preserveAspectRatio="none"
			fill="none"
			stroke="currentColor"
			aria-hidden="true"
		>
			<path d="M1 0v3M2 0v3M0 1h3M0 2h3" stroke-width="1" vector-effect="non-scaling-stroke" />
		</svg>
	{/if}

	{#if studio.shots}
		{#key studio.shots}
			<div class="flash pointer-events-none absolute inset-0 bg-white" aria-hidden="true"></div>
		{/key}
	{/if}

	{#if problem && studio.mode === 'live'}
		<div class="absolute inset-0 grid place-items-center overflow-y-auto bg-dusk p-5 text-center">
			<div class="grid max-w-sm justify-items-center gap-2">
				<Bear class="mb-1 h-14 w-auto opacity-80" />
				<h2 class="text-xl">{problem.title}</h2>
				<p class="text-sm text-white/75">{problem.copy}</p>
				<button
					type="button"
					class="mt-2 inline-flex min-h-12 items-center rounded-full bg-white px-6 font-display text-lg font-semibold text-night"
					onclick={() => studio.startCamera()}>{t.retry}</button
				>
			</div>
		</div>
	{:else if studio.camera !== 'on' && studio.mode === 'live'}
		<!-- While the camera starts, a bear says what to do. It's in the page as it loads, so the studio shows
		something friendly at once, and the words are the largest the studio ever shows, which keeps the page quick
		by the measure browsers use (the largest contentful paint). -->
		<div
			class="absolute inset-0 grid place-content-center justify-items-center gap-3 p-5 text-center"
		>
			<Bear class="h-24 w-auto sm:h-32" />
			<p class="max-w-md font-display text-2xl font-semibold text-balance sm:text-3xl">{t.hint}</p>
			<p class="flex items-center gap-2 text-white/70">
				<Icon name="camera" class="size-5 motion-safe:animate-pulse" />{t.starting}
			</p>
		</div>
	{:else if unheard}
		<p
			class="absolute inset-x-3 top-3 mx-auto w-fit max-w-[90%] rounded-3xl bg-night/85 px-4 py-2 text-center font-medium"
			role="status"
		>
			{t.voiceProblems[unheard]}
		</p>
	{:else if live && studio.frames.length < 2 && !studio.counting}
		<div
			class="absolute top-3 left-3"
			out:fade={{ duration: prefersReducedMotion.current ? 0 : 160 }}
		>
			{#key studio.frames.length}
				<Hint step={studio.frames.length ? 'move' : 'snap'} {t} />
			{/key}
		</div>
	{/if}

	{#if live && studio.trigger !== 'off' && !studio.counting}
		<div class="absolute inset-x-0 bottom-0 h-2.5 bg-night/50" aria-hidden="true">
			<div
				class="meter h-full bg-sun"
				style:transform="scaleX({studio.trigger === 'still' ? studio.settled : studio.loudness})"
			></div>
		</div>
	{/if}

	{#if studio.counting}
		<!-- The self-timer's countdown, time to take the hand away or to get into the picture, or the one to
		recording a sound. The hint makes way for it. -->
		{#key studio.counting}
			<p
				class="count pointer-events-none absolute inset-0 grid place-items-center font-display text-[9rem] leading-none font-bold text-white"
				role="timer"
				aria-label={studio.taking ? t.recordingIn(studio.counting) : t.counting(studio.counting)}
			>
				{studio.counting}
			</p>
		{/key}
	{/if}
	{#if studio.recording}
		<div class="recording pointer-events-none absolute inset-0" aria-hidden="true"></div>
	{/if}
</div>

<style>
	/* Until the page runs and measures the screen, the picture is where it will be for a new film: the same sums as
	   in arrange.ts, for a camera that lies or stands as the screen does. The words in it then never move, by any
	   measure: a transform to its middle would count as a move once it's gone. */
	.unmeasured {
		--reel: clamp(110px, min(34vw, 22dvh), 170px);
		--shape: 16 / 9;
		--space-x: calc(env(safe-area-inset-left) + 6px);
		--space-y: calc(env(safe-area-inset-top) + 4px);
		--space-width: calc(100vw - var(--space-x) - env(safe-area-inset-right) - 6px);
		--space-height: calc(
			100dvh - var(--space-y) - env(safe-area-inset-bottom) - 1.33 * var(--reel) - 18px
		);
		--width: min(var(--space-width), var(--space-height) * var(--shape));
		--height: min(var(--space-height), var(--space-width) / (var(--shape)));
		left: calc(var(--space-x) + (var(--space-width) - var(--width)) / 2);
		top: calc(var(--space-y) + (var(--space-height) - var(--height)) / 2);
		width: var(--width);
		height: var(--height);
	}
	@media (orientation: portrait) {
		.unmeasured {
			--shape: 9 / 16;
		}
	}
	/* The screens where a new film's picture is larger with the reel beside it. */
	@media (min-aspect-ratio: 155 / 100),
		(orientation: portrait) and (min-width: 600px) and (min-aspect-ratio: 2 / 3) {
		.unmeasured {
			--reel: clamp(110px, 36dvh, 180px);
			--space-x: calc(env(safe-area-inset-left) + 8px);
			--space-width: calc(
				100vw - var(--space-x) - env(safe-area-inset-right) - 1.32 * var(--reel) - 14px
			);
			--space-height: calc(100dvh - var(--space-y) - 4px);
		}
	}
	/* The flash of a picture being taken. */
	.flash {
		opacity: 0;
		animation: flash 0.28s ease-out;
	}
	@keyframes flash {
		from {
			opacity: 0.8;
		}
	}
	/* Each second of a countdown lands with a little bounce, readable over any picture. */
	.count {
		text-shadow: 0 4px 24px rgb(0 0 0 / 0.65);
		animation: count 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	@keyframes count {
		from {
			transform: scale(1.6);
			opacity: 0;
		}
	}
	/* A trigger's bar glides between the looks, ten a second. */
	.meter {
		transform-origin: 0 0;
		transition: transform 0.1s linear;
	}
	/* While a sound is recorded, the picture's edge glows, as a studio's lamp does. */
	.recording {
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 5px var(--color-coral),
			inset 0 0 26px rgb(255 90 95 / 0.6);
		animation: lamp 1.2s ease-in-out infinite alternate;
	}
	@keyframes lamp {
		to {
			opacity: 0.55;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.flash {
			animation-duration: 0.12s;
		}
		.count,
		.recording {
			animation: none;
		}
	}
</style>
