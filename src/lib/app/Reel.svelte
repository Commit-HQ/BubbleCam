<script lang="ts">
	import { onMount, untrack, type Snippet } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion, Tween } from 'svelte/motion';
	import Icon from '#lib/components/Icon.svelte';
	import type { Messages } from '#lib/i18n/index.ts';
	import { Flips } from '#lib/studio/flips.ts';
	import { clamp } from '#lib/studio/geometry.ts';
	import { knock, notch, tap } from '#lib/studio/sound.ts';
	import type { Studio } from '#lib/studio/studio.svelte.ts';
	import { drawReel, edge, socketAt, spotAt } from './reel-drawing.ts';
	import {
		apart,
		facingOf,
		holesOf,
		reach,
		socketsOf,
		stepAt,
		type Dial,
		type Round,
		type Tool
	} from './reel.ts';
	import { Wheel } from './wheel.svelte.ts';

	// The reel: a wheel with the film's pictures in its holes. The one at the gate, the yellow ring beside the
	// picture, is the one the picture shows, and after the last comes the camera's place, where the next picture
	// lands. A finger on the wheel turns it, and the film moves with it, forwards and backwards, as fast as it's
	// turned. Let go of in a hurry, it runs on until it slows down (wheel.svelte.ts), so a push goes through a long
	// film, and a press on a hole brings its picture to the gate. While the film plays, the wheel turns by itself,
	// and a finger on it stops it.
	//
	// It turns more than the film. Given buttons, it turns half around, and they come into sight in its holes, where
	// the pictures were. Given an amount, such as the zoom, it turns that along a scale on its rim. The ring is always
	// around what it turns: a picture, or a button. And a picture that's carried stays at the gate, lifted off the
	// wheel, while the film turns under it, and is put down where that stops.
	//
	// To a keyboard and a screen reader it's a slider, of the film or of the amount. The browser's own, unseen.
	let {
		studio,
		t,
		x,
		y,
		radius,
		gate,
		tools,
		about,
		dial,
		carry = false,
		scrubbing = $bindable(false),
		onfilm,
		children
	}: Round & {
		studio: Studio;
		t: Messages['app']['studio'];
		/** The buttons in its holes instead of the pictures, and what they're about, in words. */
		tools: Tool[] | undefined;
		about: string;
		/** What it turns instead of the film. */
		dial: Dial | undefined;
		/** Whether the picture at the gate goes to another place in the film as the wheel turns. */
		carry?: boolean;
		/** Whether a finger has held the wheel since it stopped the film that played. */
		scrubbing?: boolean;
		/** Turned while there are buttons in it and no amount to turn: the film is wanted back. */
		onfilm: () => void;
		/** What's in its middle. */
		children?: Snippet;
	} = $props();

	/** How far a finger moves, in pixels, before it's turning the wheel and not pressing something on it. */
	const slop = 8;

	const film = $derived(holesOf(radius));
	const sockets = $derived(socketsOf(radius));
	const { facing, way } = $derived(facingOf(gate));

	let disc = $state<HTMLElement>();
	let plate = $state<HTMLElement>();
	let canvas = $state<HTMLCanvasElement>();
	const wheel = new Wheel();
	const count = $derived(studio.frames.length);
	const carries = $derived(carry && studio.mode === 'review' && count > 1);
	/** The last place there is to turn to. A picture that's carried can't go after the camera's. */
	const end = $derived(carries ? count - 1 : count);
	/** The place that was last at the gate. */
	let under = $state(0);
	/** Whether a finger's push or a key turns the wheel: the picture then follows it, not it the picture. */
	let leads = false;
	/** Whether the picture at the gate has been carried off its place, and not put down yet. */
	let carried = false;
	/** Whether a finger has turned the wheel since the studio opened. */
	let turned = $state(false);
	/** The pictures taken, as the wheel knows of them, and how many are on it: the last may still be on its way. */
	let taken = 0;
	let landed = $state(0);
	let landing: ReturnType<typeof setTimeout> | undefined;

	/** The frame that turns the wheel on, while it turns, and when the last one was. */
	let frame = 0;
	let last = 0;

	function start() {
		if (frame) return;
		last = performance.now();
		frame = requestAnimationFrame(turn);
	}

	function turn(now: number) {
		if (wheel.move(clamp(0, now - last, 50), end)) knock();
		last = now;
		frame = wheel.turning ? requestAnimationFrame(turn) : 0;
		if (!leads) return;
		pass();
		if (wheel.goal === under) settle();
	}

	function go(place: number, pace?: number) {
		wheel.go(place, prefersReducedMotion.current ? 1 : pace);
		start();
	}

	const flips = new Flips();
	const thumbs = new Map<string, ImageBitmap>();
	/** Counts the thumbnails decoded, so the wheel is drawn again with each. */
	let decoded = $state(0);
	let buzzed = 0;

	function click() {
		notch();
		// A wheel that runs fast would buzz without a break.
		const now = performance.now();
		if (now - buzzed < 45) return;
		buzzed = now;
		tap();
	}

	/** Shows what has come to the gate under the finger, or from its push. */
	function pass() {
		const now = clamp(0, Math.round(wheel.at), end);
		if (now === under) return;
		click();
		if (carries) {
			studio.move(under, now);
			carried = true;
		} else if (now === count) studio.live();
		else {
			const { id } = studio.frames[now];
			studio.flick(now, flips.get(id) ?? thumbs.get(id));
		}
		under = now;
	}

	/** The wheel has come to rest: the picture at the gate shows at its own size, or the camera is back. */
	function settle() {
		leads = false;
		if (carried) putDown();
		else if (under < count) studio.select(under);
		else if (studio.mode !== 'live') studio.live();
	}

	/** The picture that was carried stays where it is now. */
	function putDown() {
		if (!carried) return;
		carried = false;
		studio.moved(under);
	}

	// Whatever else changes the picture turns the wheel to it: the shutter, the bin, the buttons, the film that plays.
	$effect(() => {
		const { mode, selected, showing, shots } = studio;
		const pictures = count;
		untrack(() => follow(mode, pictures, selected, showing, shots));
	});

	function follow(
		mode: Studio['mode'],
		pictures: number,
		selected: number,
		showing: number,
		shots: number
	) {
		if (grip?.what === 'film') return;
		if (leads) {
			// What the wheel itself changed as it ran on. Anything else, such as the play button, ends its run.
			if (shots === taken && (mode === 'live' ? under === pictures : selected === under)) return;
			leads = false;
			putDown();
		}
		clearTimeout(landing);
		if (mode === 'play') {
			landed = pictures;
			// The film is wound to its start before it plays, and waits there for a recording's countdown. A wheel that
			// spins by itself is what someone who asked for less motion doesn't want, so theirs stays at the start.
			const calm = prefersReducedMotion.current;
			const waits = showing < 0;
			wheel.play(calm || waits ? 0 : showing, pictures, calm ? 1 : waits ? 160 : 45);
			return start();
		}
		wheel.unwind(pictures);
		if (mode === 'live' && shots !== taken) {
			taken = shots;
			landing = setTimeout(() => {
				landed = count;
				under = count;
				if (studio.mode === 'live' && !grip && !leads) go(count);
			}, 430);
			return;
		}
		landed = pictures;
		under = mode === 'review' ? selected : pictures;
		go(under);
	}

	// The thumbnails are decoded as they come, and let go with their pictures.
	const asked = new Set<string>();
	$effect(() => {
		const here = new Set(studio.frames.map(({ id }) => id));
		for (const id of asked) {
			if (here.has(id)) continue;
			asked.delete(id);
			thumbs.get(id)?.close();
			thumbs.delete(id);
		}
		for (const { id, thumb } of studio.frames) {
			if (!thumb || asked.has(id)) continue;
			asked.add(id);
			createImageBitmap(thumb).then(
				(picture) => {
					if (!asked.has(id)) return picture.close();
					thumbs.set(id, picture);
					decoded++;
				},
				() => {}
			);
		}
	});
	// The copies to flip through are decoded once the pictures have been left alone for a moment, and saved.
	$effect(() => {
		if (!studio.loaded || studio.mode === 'play' || !studio.film) return;
		const ids = studio.frames.map(({ id }) => id);
		const width = studio.film.width >= studio.film.height ? 640 : 360;
		let outdated = false;
		const timer = setTimeout(async () => {
			await studio.saved();
			if (!outdated) void flips.keep(ids, wheel.at, width);
		}, 400);
		return () => {
			outdated = true;
			clearTimeout(timer);
		};
	});
	onMount(() => () => {
		cancelAnimationFrame(frame);
		clearTimeout(landing);
		putDown();
		flips.close();
		asked.clear();
		for (const picture of thumbs.values()) picture.close();
	});

	/** A finger on the wheel. */
	type Grip = {
		id: number;
		/** What it turns. */
		what: 'film' | 'dial' | 'nothing';
		/** Where on the wheel it is, and when it got there. */
		angle: number;
		time: number;
		/** Where it has turned the film or the amount to, between two places or steps as well. */
		at: number;
		/** How fast it turns the film, in places a millisecond, and how far it has come, in pixels. */
		speed: number;
		travelled: number;
		/** Whether it stopped the wheel as it came down, so letting go isn't a press on a hole. */
		caught: boolean;
		/** Whether it came down on a button, which it presses unless it moves on. */
		button: boolean;
	};
	let grip: Grip | undefined;
	/** Whether the last finger on the wheel turned it. */
	let dragged = false;

	const angleOf = (event: PointerEvent) => {
		const box = disc!.getBoundingClientRect();
		return Math.atan2(
			event.clientY - box.y - box.height / 2,
			event.clientX - box.x - box.width / 2
		);
	};

	function grab(event: PointerEvent) {
		const target = event.target as Element;
		const button = Boolean(plate?.contains(target) && target.closest('button'));
		if (grip || event.button || studio.taking || !(button || disc!.contains(target))) return;
		const what = dial ? 'dial' : tools ? 'nothing' : 'film';
		if (what === 'film' && !count) return;
		dragged = false;
		if (!button) disc!.setPointerCapture(event.pointerId);
		grip = {
			id: event.pointerId,
			what,
			angle: angleOf(event),
			time: event.timeStamp,
			at: dial?.at ?? 0,
			speed: 0,
			travelled: 0,
			caught: false,
			button
		};
		if (what === 'film') hold(grip);
	}

	/** The film stops under the finger, which turns it from here on. */
	function hold(grip: Grip) {
		const ran = leads;
		leads = false;
		cancelAnimationFrame(frame);
		frame = 0;
		scrubbing = stopFilm();
		wheel.stop();
		under = clamp(0, Math.round(wheel.at), end);
		grip.what = 'film';
		grip.at = wheel.at;
		grip.caught = ran || scrubbing;
	}

	/** The film that plays stops at the picture it was at, and says whether it did. */
	function stopFilm() {
		if (studio.mode !== 'play') return false;
		wheel.unwind(count);
		const at = prefersReducedMotion.current ? studio.showing : wheel.at;
		wheel.pull(clamp(0, at, count - 1), end);
		studio.pause();
		return true;
	}

	function drag(event: PointerEvent) {
		if (event.pointerId !== grip?.id) return;
		// A mouse that flew off the button it pressed was let go of somewhere else.
		if (!event.buttons) return release(event);
		const angle = angleOf(event);
		const by = apart(grip.angle, angle);
		const passed = Math.max(1, event.timeStamp - grip.time);
		grip.angle = angle;
		grip.time = event.timeStamp;
		grip.travelled += Math.abs(by) * film.ring;
		if (grip.travelled > slop) {
			dragged = turned = true;
			if (!disc!.hasPointerCapture(event.pointerId)) disc!.setPointerCapture(event.pointerId);
			if (grip.what === 'nothing') {
				onfilm();
				hold(grip);
			}
		} else if (grip.button || grip.what === 'nothing') return;
		if (grip.what === 'dial') {
			// Clockwise is more, and the scale's knob goes with the finger.
			if (!dial) return;
			grip.at = clamp(0, grip.at + (by * dial.most) / (2 * reach), dial.most);
			return set(Math.round(grip.at));
		}
		const places = (-way * by) / film.step;
		grip.speed = grip.speed * 0.6 + (places / passed) * 0.4;
		grip.at += places;
		wheel.pull(grip.at, end);
		pass();
	}

	function set(to: number) {
		if (!dial || to === dial.at) return;
		click();
		dial.set(to);
	}

	function release(event: PointerEvent) {
		if (event.pointerId !== grip?.id) return;
		const { what, travelled, speed, time, caught, button } = grip;
		const pressed = event.type === 'pointerup' && travelled < slop && !button;
		grip = undefined;
		scrubbing = false;
		const off = apart(facing, angleOf(event));
		if (what === 'dial' && dial) {
			// A press on the scale sets what's there, unless it may have been for a button and missed it.
			const step = pressed && !tools ? stepAt(off, dial.most) : undefined;
			if (step !== undefined) set(step);
			dial.keep?.();
		}
		if (what !== 'film') return;
		leads = true;
		// A finger that rested before it let go doesn't push.
		const pushes = !pressed && !carries && !prefersReducedMotion.current;
		if (pushes && event.timeStamp - time < 80 && wheel.push(speed)) return start();
		// A press on a hole brings its picture to the gate.
		const by = pressed && !caught ? (way * off) / film.step : 0;
		go(clamp(0, Math.round(wheel.at + by), end), 110);
	}

	/** Turns the film or the amount by so many places or steps, for a keyboard or a screen reader. */
	function turnBy(by: number) {
		if (studio.taking) return;
		if (dial) {
			set(clamp(0, dial.at + by, dial.most));
			return dial.keep?.();
		}
		if (!count) return;
		if (tools) onfilm();
		stopFilm();
		const from = (leads ? wheel.goal : undefined) ?? clamp(0, Math.round(wheel.at), end);
		leads = true;
		go(clamp(0, from + by, end), 70);
	}

	function keys(event: KeyboardEvent) {
		// Down is the next picture, as on the wheel beside the picture, but less of an amount, as on any slider.
		const down = dial ? -1 : 1;
		const by = {
			ArrowLeft: -1,
			ArrowRight: 1,
			ArrowDown: down,
			ArrowUp: -down,
			Home: -Infinity,
			End: Infinity
		}[event.key];
		if (!by) return;
		event.preventDefault();
		turnBy(by);
	}

	// The wheel turns half around between the film and the buttons, which stay on it until they're out of sight, as
	// the scale does until it has faded.
	let kept = $state.raw<Tool[]>([]);
	let scale = $state.raw<Dial>();
	$effect.pre(() => {
		if (tools) kept = tools;
	});
	$effect.pre(() => {
		if (dial) scale = dial;
	});
	const open = $derived(tools !== undefined);
	const measured = $derived(dial !== undefined);
	/** The hole of the button the wheel turns an amount for. */
	const held = $derived(tools?.find((tool) => tool.held)?.place);
	const share = $derived(dial && dial.at / Math.max(1, dial.most));
	const quick = (duration: number) => ({ duration: prefersReducedMotion.current ? 0 : duration });
	/** How far the wheel has turned from the film to the buttons, and how much of the ring and the scale shows. */
	const over = new Tween(0, { easing: cubicOut });
	const ring = new Tween(1, { easing: cubicOut });
	const lit = new Tween(0, { easing: cubicOut });
	/** Which hole the ring is around, and how far along the scale its knob is. */
	const ringAt = new Tween(0, { easing: cubicOut });
	const knob = new Tween(0, { easing: cubicOut });
	$effect(() => {
		void over.set(open ? 1 : 0, quick(480));
	});
	$effect(() => {
		void ring.set(!open || held !== undefined ? 1 : 0, quick(200));
	});
	$effect(() => {
		void lit.set(measured ? 1 : 0, quick(260));
	});
	$effect(() => {
		void ringAt.set(held ?? 0, quick(240));
	});
	$effect(() => {
		if (share !== undefined) void knob.set(share, quick(grip ? 40 : 200));
	});
	let teeth = 0;
	$effect(() => {
		const now = Math.round(over.current * 7);
		if (now !== teeth) notch();
		teeth = now;
	});

	const placed = $derived({ radius, gate, over: over.current });
	$effect(() => {
		void decoded;
		if (!canvas) return;
		drawReel(canvas, {
			...placed,
			at: wheel.at,
			endless: wheel.endless,
			frames: studio.frames,
			landed,
			thumbs,
			holds: studio.holds,
			lifted: carries ? under : undefined,
			plays: studio.mode === 'play',
			sockets: kept.map(({ place }) => place),
			ringAt: ringAt.current,
			ring: ring.current,
			dial: scale,
			lit: lit.current,
			knob: knob.current
		});
	});

	/** The picture that's shown, or the place after the last for the camera. */
	const looked = $derived(
		studio.mode === 'live'
			? count
			: Math.max(0, studio.mode === 'play' ? studio.showing : studio.selected)
	);
	/** The same as the slider counts it, from one. */
	const counted = $derived(dial ? dial.at : clamp(1, looked + 1, end + 1));
	/** Whether the wheel shows that it turns: it hasn't been yet, and there's something to turn it for. */
	const calls = $derived(
		!turned && !open && !measured && studio.mode === 'live' && count >= 3 && !studio.counting
	);
</script>

<div
	class="reel absolute top-0 left-0"
	style:transform="translate({x}px, {y}px)"
	role="presentation"
	onpointerdown={grab}
	onpointermove={drag}
	onpointerup={release}
	onpointercancel={release}
	oncontextmenu={(event) => event.preventDefault()}
>
	<input
		type="range"
		class="slider"
		style:width="{2 * radius}px"
		style:height="{2 * radius}px"
		aria-label={dial?.label ?? t.reel}
		aria-valuetext={dial?.text ?? (studio.mode === 'live' ? t.camera : t.frame(looked + 1))}
		min={dial ? 0 : 1}
		max={dial ? dial.most : end + 1}
		step="1"
		value={counted}
		disabled={studio.taking !== undefined || (!dial && !count)}
		onkeydown={keys}
		oninput={(event) => turnBy(event.currentTarget.valueAsNumber - counted)}
	/>
	<div
		bind:this={disc}
		class="wheel {calls ? 'calls' : ''}"
		style:width="{2 * radius}px"
		style:height="{2 * radius}px"
	>
		<canvas
			bind:this={canvas}
			class="pointer-events-none absolute"
			style:inset="-{edge}px"
			style:width="{2 * (radius + edge)}px"
			style:height="{2 * (radius + edge)}px"
			aria-hidden="true"
		></canvas>
	</div>
	{#if over.current > 0.02}
		<div
			bind:this={plate}
			role="group"
			aria-label={about}
			inert={!open}
			style:opacity={clamp(0, over.current * 1.5 - 0.5, 1)}
		>
			{#each kept as tool (tool.name)}
				{@const spot = spotAt(socketAt(placed, tool.place), sockets.ring)}
				<button
					type="button"
					class="tool {tool.face ?? ''}"
					style:--size="{sockets.size}px"
					style:transform="translate(-50%, -50%) translate({spot.x}px, {spot.y}px)"
					aria-label={tool.label}
					aria-pressed={tool.pressed ?? tool.held}
					onclick={(event) => {
						// A finger that went on to turn the wheel wasn't pressing the button it came down on.
						if (!dragged || !event.detail) tool.press();
					}}
				>
					<span class="grid place-items-center" style:opacity={tool.strength}>
						{#if tool.text}{tool.text}{:else}<Icon name={tool.icon} class="size-6.5" />{/if}
					</span>
					{#if tool.records}<span class="dot"></span>{/if}
				</button>
			{/each}
		</div>
	{/if}
	{#if children}
		<div class="absolute -translate-1/2">{@render children()}</div>
	{/if}
</div>

<style>
	.reel {
		width: 0;
		height: 0;
		touch-action: none;
	}
	.slider {
		position: absolute;
		margin: 0;
		translate: -50% -50%;
		appearance: none;
		opacity: 0;
		pointer-events: none;
	}
	.wheel {
		position: absolute;
		translate: -50% -50%;
		border-radius: 999px;
		cursor: grab;
		touch-action: none;
		box-shadow: 0 8px 18px rgb(0 0 0 / 0.45);
	}
	.wheel:active {
		cursor: grabbing;
	}
	.slider:focus-visible + .wheel {
		outline: 3px solid #fff;
		outline-offset: 2px;
	}
	/* A button set into the wheel: it sinks into its hole when it's pressed. */
	.tool {
		--face: #4f4a9c;
		--edge: #2a2760;
		--ink: #fff;
		position: absolute;
		display: grid;
		place-items: center;
		width: var(--size);
		height: var(--size);
		border-radius: 999px;
		color: var(--ink);
		font-family: var(--font-display);
		font-weight: 700;
		font-size: calc(var(--size) * 0.36);
		line-height: 1;
		white-space: nowrap;
		touch-action: none;
		background: var(--face);
		box-shadow:
			inset 0 2px 0 rgb(255 255 255 / 0.25),
			inset 0 -3px 0 var(--edge);
		transition:
			background-color 0.2s,
			box-shadow 0.08s;
	}
	.tool > span {
		transition: translate 0.08s;
	}
	.tool:active {
		box-shadow:
			inset 0 3px 5px rgb(0 0 0 / 0.45),
			inset 0 -1px 0 var(--edge);
	}
	.tool:active > span {
		translate: 0 2px;
	}
	.tool:focus-visible {
		outline: 3px solid #fff;
		outline-offset: 1px;
	}
	.sky {
		--face: var(--color-sky);
		--edge: #1b7fc0;
		--ink: var(--color-night);
	}
	.sun {
		--face: var(--color-sun);
		--edge: #c98d17;
		--ink: var(--color-night);
	}
	.coral {
		--face: var(--color-coral);
		--edge: #b32f3a;
	}
	/* The red dot of a recorder. */
	.dot {
		position: absolute;
		top: 8%;
		right: 8%;
		width: 9px;
		height: 9px;
		border: 2px solid #100f26;
		border-radius: 999px;
		box-sizing: content-box;
		background: var(--color-coral);
	}
	@media (prefers-reduced-motion: no-preference) {
		.reel {
			transition: transform 0.45s cubic-bezier(0.3, 1.1, 0.4, 1);
		}
		/* Until it has been turned once, the wheel shows that it turns. */
		.calls {
			animation: turn 4.5s ease-in-out 1.2s infinite;
		}
	}
	@keyframes turn {
		0%,
		72%,
		100% {
			transform: none;
		}
		80% {
			transform: rotate(16deg);
		}
		90% {
			transform: rotate(-9deg);
		}
	}
</style>
