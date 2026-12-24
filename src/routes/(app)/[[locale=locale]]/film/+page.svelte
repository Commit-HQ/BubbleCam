<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { arrange, insetsAt, type Room } from '#lib/app/arrange.ts';
	import GateDialog from '#lib/app/GateDialog.svelte';
	import { gateOf } from '#lib/app/reel.ts';
	import StudioControls from '#lib/app/StudioControls.svelte';
	import VideoDialog from '#lib/app/VideoDialog.svelte';
	import Viewfinder from '#lib/app/Viewfinder.svelte';
	import { messages } from '#lib/i18n/index.ts';
	import { appPath } from '#lib/paths.ts';
	import type { Film } from '#lib/studio/films.ts';
	import { fillScreen } from '#lib/studio/fullscreen.ts';
	import { orientationOf } from '#lib/studio/geometry.ts';
	import { heldAs, lockRotation, locksRotation, turnedBy } from '#lib/studio/rotation.ts';
	import { wake } from '#lib/studio/sound.ts';
	import { Studio } from '#lib/studio/studio.svelte.ts';
	import { onMount } from 'svelte';
	import type { PageProps } from './$types';

	// The studio, where a cartoon is shot: the picture, as large as the screen has room for, and the reel with the
	// big button and the others around it (StudioControls.svelte). The reel is beside the picture or under it,
	// whichever leaves the picture larger (arrange.ts), and rolls aside while the cartoon plays, so there it's
	// larger still. The cartoon in the address opens; without one, the first picture starts a new cartoon, which
	// the address then names, so going back to it or reloading returns to it. What a grown-up chose in the settings
	// shows here: the advanced tools have buttons of their own, and the screen is kept from turning where that was
	// asked and can be done.
	let { data }: PageProps = $props();
	const t = $derived(messages[data.locale].app);

	const studio = new Studio();
	/** Whether the cartoon waits, where it was watched, for its video to be made, or for the sum before that. */
	let away = $state(false);
	/** Whether the sum is being asked, where a grown-up guards making a video. */
	let asking = $state(false);
	/** The cartoon whose video is being made, while its dialog is open. */
	let saving = $state.raw<Film>();
	/** Whether a finger has held the reel since it stopped the cartoon. */
	let scrubbing = $state(false);

	/** The screen's size, once the page runs, and the element whose padding is what a notch and the like take. */
	let width = $state(0);
	let height = $state(0);
	let edges = $state<HTMLElement>();
	/** Counts the turns of the device: one turned right round has its notch on the other side of the same screen. */
	let turned = $state(0);
	const room = $derived.by((): Room | undefined => {
		void turned;
		if (!width || !height || !edges) return undefined;
		const style = getComputedStyle(edges);
		const inset = (side: string) => parseFloat(style.getPropertyValue(`padding-${side}`)) || 0;
		const insets = {
			top: inset('top'),
			right: inset('right'),
			bottom: inset('bottom'),
			left: inset('left')
		};
		return { width, height, insets: insetsAt(insets, turnedBy()) };
	});
	/** Whether the reel is rolled aside: the cartoon plays, or waits where it was watched. */
	const aside = $derived(studio.mode === 'play' || scrubbing || away);
	const place = $derived.by(() => {
		if (!room) return undefined;
		// Until the camera shows what it sees, a new cartoon most likely lies or stands as the screen does.
		const lies = { width: 16, height: 9 };
		const stands = { width: 9, height: 16 };
		return arrange(
			room,
			studio.shape ?? (orientationOf(room) === 'landscape' ? lies : stands),
			aside
		);
	});

	const said = $derived.by(() => {
		const event = studio.event;
		switch (event?.type) {
			case 'taken':
				return t.studio.taken(event.count);
			case 'removed':
				return t.studio.removed;
			case 'moved':
				return t.studio.moved(event.count);
			case 'voiced':
				return t.studio.sounds.recorded[event.layer];
			case 'unvoiced':
				return t.studio.sounds.removed[event.layer];
			default:
				return '';
		}
	});

	/** Makes a video of the cartoon that plays, which stops for it, and afterwards plays on. */
	function save() {
		if (away) return;
		away = true;
		studio.pause();
		// The tap is what lets a video that's recorded as the cartoon plays hear the cartoon's sounds.
		if (studio.sounded) wake();
		if (studio.settings.guardVideo) asking = true;
		else void make();
	}

	async function make() {
		asking = false;
		saving = await studio.saved();
		if (!saving) watch();
	}

	/** Back to watching the cartoon, from its video or the sum before it. */
	function watch() {
		asking = false;
		saving = undefined;
		away = false;
		studio.play();
	}

	/** Back to the cartoons, once the last pictures are saved, so the cartoon there has them all. */
	async function leave(event: MouseEvent) {
		event.preventDefault();
		await studio.saved();
		await goto(appPath(data.locale));
	}

	/**
	 * Keys for a computer's keyboard, and for the remote shutters sold for selfies, which press Enter or a
	 * volume key: Space or Enter presses the big button, unless another button has the focus and takes the key
	 * itself. The reel, which has the focus once it's been turned with the arrows, has no use for either.
	 */
	function keys(event: KeyboardEvent) {
		if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || away) return;
		const onButton = (event.target as Element).closest?.('button, a');
		switch (event.key) {
			case ' ':
			case 'Enter':
				if (onButton) return;
				break;
			case 'AudioVolumeUp':
			case 'AudioVolumeDown':
				break;
			case 'Backspace':
			case 'Delete':
				event.preventDefault();
				return studio.remove();
			case 'p':
				if (studio.taking) return studio.press();
				return studio.mode === 'play' ? studio.pause() : studio.play();
			case 'g':
				studio.ghost = !studio.ghost;
				return;
			default:
				return;
		}
		event.preventDefault();
		studio.press();
	}

	onMount(() => {
		studio.onstart = (id) =>
			void goto(appPath(data.locale, { id }), { replace: true, shallow: true });
		studio.configure();
		const shrink = fillScreen();
		// The screen is kept as the cartoon lies or stands; a new one's shape is the one chosen for new cartoons,
		// or else the way the device is held as the studio opens.
		let turn: (() => void) | undefined;
		let closed = false;
		void studio.load(page.url.searchParams.get('id')).then(() => {
			if (closed || !studio.settings.lock || !locksRotation()) return;
			const chosen = studio.settings.shape === 'auto' ? heldAs() : studio.settings.shape;
			turn = lockRotation(studio.film ? orientationOf(studio.film) : chosen);
		});
		void studio.startCamera();

		// The screen stays on while shooting, which can take a while between pictures. The camera stops when the
		// app goes into the background, as phones do anyway, and starts again when it's back.
		let lock: WakeLockSentinel | undefined;
		const awake = async () => {
			try {
				lock = await navigator.wakeLock?.request('screen');
			} catch {
				// A screen that dims is only a nuisance.
			}
		};
		const visibility = () => {
			if (document.visibilityState === 'visible') {
				void awake();
				if (studio.camera === 'off') void studio.startCamera();
			} else studio.hide();
		};
		void awake();
		document.addEventListener('visibilitychange', visibility);
		return () => {
			document.removeEventListener('visibilitychange', visibility);
			void lock?.release().catch(() => {});
			closed = true;
			turn?.();
			shrink();
			studio.close();
		};
	});
</script>

<svelte:head>
	<title>BubbleCam</title>
	<meta name="description" content={messages[data.locale].description} />
	<meta name="theme-color" content="#14132c" />
</svelte:head>

<svelte:window onkeydown={keys} onorientationchange={() => turned++} />

<!-- While the video is on its way the studio stays in view, and takes no presses. -->
<div
	class="studio-room fixed inset-0 studio text-white {away ? 'pointer-events-none' : ''}"
	bind:clientWidth={width}
	bind:clientHeight={height}
>
	<div bind:this={edges} class="edges invisible absolute" aria-hidden="true"></div>
	<Viewfinder
		{studio}
		t={t.studio}
		rect={place?.picture}
		square={place?.square}
		gate={place && gateOf(place.reel)}
	/>
	{#if place}
		<StudioControls
			{studio}
			{t}
			{place}
			{aside}
			bind:scrubbing
			home={appPath(data.locale)}
			onhome={leave}
			onvideo={save}
		/>
	{/if}
	{#if studio.sounded}<p class="sr-only">{t.studio.hasSound(studio.sounded)}</p>{/if}
	<p class="sr-only" aria-live="polite">{said}</p>
</div>

{#if asking}
	<GateDialog
		t={t.gate}
		copy={t.gate.video.copy}
		open={t.gate.video.open}
		onpass={make}
		onclose={watch}
	/>
{/if}

{#if saving}
	<VideoDialog
		film={saving}
		quality={studio.settings.video}
		loops={studio.settings.loops}
		onloops={studio.advanced ? (loops) => studio.setLoops(loops) : undefined}
		t={t.video}
		onclose={watch}
	/>
{/if}

<style>
	/* A dark room with a soft glow from above, so the camera's picture is the brightest thing on screen. The reel's
	   far side is past its edge: clipped, not hidden, since what's hidden still scrolls into view, as when the
	   reel gets the focus. */
	.studio-room {
		overflow: hidden;
		overflow: clip;
		background:
			radial-gradient(50rem 30rem at 50% -10%, rgb(107 92 255 / 0.28), transparent 70%),
			radial-gradient(30rem 20rem at 100% 100%, rgb(63 184 255 / 0.12), transparent 70%),
			var(--color-night);
	}
	/* What the screen's rounded corners, a notch, and the device's own bars take (viewport-fit=cover in app.html),
	   for the page to read. */
	.edges {
		padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom)
			env(safe-area-inset-left);
	}
</style>
