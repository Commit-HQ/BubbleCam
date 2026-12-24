<script lang="ts">
	import { tick } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fade } from 'svelte/transition';
	import Icon, { type IconName } from '#lib/components/Icon.svelte';
	import type { Messages } from '#lib/i18n/index.ts';
	import { layers, type Layer } from '#lib/studio/films.ts';
	import {
		ghostRange,
		holdRange,
		timerChoices,
		volumeRange,
		zoomRange
	} from '#lib/studio/settings.ts';
	import type { Speed, Studio } from '#lib/studio/studio.svelte.ts';
	import { recordsVoice } from '#lib/studio/voice.ts';
	import type { Place, Spot } from './arrange.ts';
	import Glyph, { type GlyphName } from './Glyph.svelte';
	import Reel from './Reel.svelte';
	import type { Dial, Tool } from './reel.ts';
	import ShutterButton from './ShutterButton.svelte';
	import ToyButton, { type Face } from './ToyButton.svelte';

	// The studio's controls: the reel, with the big button in its middle, and the buttons around it. Those are for
	// what the picture shows now, and never more than a child can take in: to the cartoons, the ghost, play, and the
	// bin while the camera shows; the sounds, the speed, pause, and the video while the cartoon plays.
	//
	// What a button opens sits in the reel, in the film's place, so the picture never moves or shrinks for it and
	// nothing ever covers it: the advanced tools while the camera shows, the sounds while the cartoon plays, and how
	// long a picture is held, or where it goes, while it's looked at. A button in the reel says yes or no, and the
	// reel, turned, says how much. Once the picture shows something else, the reel goes back to the film.
	let {
		studio,
		t,
		place,
		aside,
		home,
		scrubbing = $bindable(false),
		onhome,
		onvideo
	}: {
		studio: Studio;
		t: Messages['app'];
		place: Place;
		/** Whether the reel has rolled aside for a cartoon that plays, or that waits while a finger turns it. */
		aside: boolean;
		/** The cartoons' page, and what has to happen on the way there. */
		home: string;
		onhome: (event: MouseEvent) => void;
		/** Whether a finger has held the reel since it stopped the cartoon. */
		scrubbing?: boolean;
		onvideo: () => void;
	} = $props();
	const s = $derived(t.studio);
	const count = $derived(studio.frames.length);
	/** Whether this browser can record a sound. */
	const records = recordsVoice();
	const quick = $derived({ duration: prefersReducedMotion.current ? 0 : 160 });

	/** What can be open in the reel, and what the picture shows then. */
	const extras = { tools: 'live', sounds: 'play', hold: 'review', carry: 'review' } as const;
	type Extra = keyof typeof extras;
	let asked = $state<Extra>();
	const extra = $derived(
		asked && extras[asked] === studio.mode && !studio.taking ? asked : undefined
	);
	const toggle = (to: Extra) => (asked = asked === to ? undefined : to);
	// A picture taken or deleted has the film back in the reel too: a new picture needs somewhere to land.
	$effect(() => {
		void [studio.mode, count];
		asked = undefined;
	});

	/** What the reel turns while the camera's tools are in it. */
	let turns = $state<'zoom' | 'ghost'>('zoom');
	/** The sound whose loudness the reel turns, once there is one, until it's deleted. */
	let picked = $state<Layer>();
	const chosen = $derived(picked && studio.sounds[picked] ? picked : undefined);
	const icons = { voice: 'mic', ambience: 'audioLines', music: 'music' } as const;

	function record(layer: Layer) {
		picked = layer;
		// The plain studio has one sound, and nothing to set about it once it's recorded.
		if (!studio.advanced) asked = undefined;
		void studio.record(layer);
	}

	function remove(layer: Layer) {
		// Another sound isn't chosen by itself, so a bin pressed twice deletes one.
		picked = undefined;
		if (!studio.advanced) asked = undefined;
		studio.removeSound(layer);
	}

	function openSounds() {
		// Without a sound to choose from, the plain studio's microphone records at once.
		if (!studio.advanced && !studio.sounds.voice) return record('voice');
		picked = layers.find((layer) => studio.sounds[layer]);
		toggle('sounds');
	}

	/** The advanced tools, in the reel's holes while the camera shows. */
	const cameraTools = $derived.by((): Tool[] => {
		const { timer, grid, trigger } = studio;
		const presses = (name: 'still' | 'clap', icon: IconName, place: number): Tool => ({
			name,
			label: `${s.triggers.title}: ${s.triggers[name]}`,
			icon,
			place,
			face: trigger === name ? 'sky' : undefined,
			pressed: trigger === name,
			press: () => void studio.setTrigger(trigger === name ? 'off' : name)
		});
		return [
			{
				name: 'zoom',
				label: s.zoom,
				icon: 'zoomIn',
				place: -2.5,
				held: turns === 'zoom',
				press: () => (turns = 'zoom')
			},
			{
				name: 'ghost',
				label: s.ghostStrength,
				icon: 'ghost',
				place: -1.5,
				strength: 0.4 + 0.6 * studio.ghostStrength,
				held: turns === 'ghost',
				press: () => {
					turns = 'ghost';
					studio.ghost = true;
				}
			},
			{
				name: 'grid',
				label: s.grid,
				icon: 'grid3x3',
				place: -0.5,
				face: grid ? 'sky' : undefined,
				pressed: grid,
				press: () => studio.setGrid(!grid)
			},
			{
				// Each press picks the next countdown, and the seconds show while there is one.
				name: 'timer',
				label: s.timer(timer),
				icon: 'timer',
				place: 0.5,
				text: timer ? t.seconds(timer) : undefined,
				face: timer ? 'sky' : undefined,
				press: () =>
					studio.setTimer(timerChoices[(timerChoices.indexOf(timer) + 1) % timerChoices.length])
			},
			presses('still', 'eye', 1.5),
			presses('clap', 'ear', 2.5)
		];
	});

	/**
	 * The cartoon's sounds, in the reel's holes while it plays. A press on one that isn't there yet records it, and
	 * on one that is chooses it, for the reel to turn its loudness and for the two buttons beside the sounds, which
	 * record it again and delete it. The plain studio has the voice alone, and only those two buttons.
	 */
	const soundTools = $derived.by((): Tool[] => {
		const again = (layer: Layer, place: number): Tool => ({
			name: 'again',
			label: s.sounds.again[layer],
			icon: icons[layer],
			place,
			face: 'coral',
			press: () => record(layer)
		});
		const bin = (layer: Layer, place: number): Tool => ({
			name: 'bin',
			label: s.sounds.remove[layer],
			icon: 'trash2',
			place,
			press: () => remove(layer)
		});
		if (!studio.advanced) return [again('voice', -0.5), bin('voice', 0.5)];
		const sounds = layers.map((layer, index): Tool => {
			const at = { name: layer, icon: icons[layer], place: index - 1 };
			return studio.sounds[layer]
				? {
						...at,
						label: s.sounds.volume[layer],
						face: 'sun',
						held: layer === chosen,
						press: () => (picked = layer)
					}
				: { ...at, label: s.sounds.record[layer], records: true, press: () => record(layer) };
		});
		return chosen ? [again(chosen, -2), ...sounds, bin(chosen, 2)] : sounds;
	});
	const tools = $derived(
		extra === 'tools' ? cameraTools : extra === 'sounds' ? soundTools : undefined
	);

	/** An amount within one of the settings' ranges, as the reel's steps. */
	const steps = (
		range: { min: number; max: number; step: number },
		value: number,
		set: (value: number) => void
	) => ({
		at: Math.round((value - range.min) / range.step),
		most: Math.round((range.max - range.min) / range.step),
		set: (at: number) => set(Number((range.min + at * range.step).toFixed(2)))
	});

	/** What the reel turns instead of the film. */
	const dial = $derived.by((): Dial | undefined => {
		// How far through the cartoon a recording is, which ends with it.
		if (studio.recording)
			return {
				label: s.recording,
				text: s.recording,
				at: Math.max(0, studio.showing),
				most: count - 1,
				records: true,
				set: () => {}
			};
		if (extra === 'tools')
			return turns === 'zoom'
				? {
						label: s.zoom,
						text: t.percent(studio.zoom),
						...steps(zoomRange, studio.zoom, (zoom) => studio.setZoom(zoom))
					}
				: {
						label: s.ghostStrength,
						text: t.percent(studio.ghostStrength),
						...steps(ghostRange, studio.ghostStrength, (strength) =>
							studio.setGhostStrength(strength)
						)
					};
		if (extra === 'sounds' && studio.advanced && chosen) {
			const layer = chosen;
			return {
				label: s.sounds.volume[layer],
				text: t.percent(studio.volumes[layer]),
				...steps(volumeRange, studio.volumes[layer], (volume) => studio.setVolume(layer, volume)),
				keep: () => studio.keepVolume(layer)
			};
		}
		if (extra !== 'hold') return undefined;
		const held = studio.holds[studio.frames[studio.selected]?.id] ?? 0;
		return {
			label: s.hold,
			text: t.seconds(held),
			written: true,
			...steps(holdRange, held, (seconds) => studio.hold(seconds)),
			keep: () => studio.held()
		};
	});

	/** A button around the reel. */
	type Corner = {
		name: string;
		spot: Spot;
		label: string;
		face?: Face;
		/** The picture on it, an outline or a solid one, and how it moves, or lies. */
		icon?: IconName;
		glyph?: GlyphName;
		moves?: string;
		/** A number on its shoulder. */
		badge?: number;
		pressed?: boolean;
		disabled?: boolean;
		href?: string;
		press: (event: MouseEvent) => void;
	};
	/** A button that opens something in the reel, lit while it's there. */
	const opens = (to: Extra, face: Face = 'glass') => ({
		face: extra === to ? ('sky' as const) : face,
		pressed: extra === to,
		press: () => void toggle(to)
	});

	/** Five pictures after the cartoon was last watched, the play button calls. */
	let watched = $state(0);
	$effect(() => {
		if (studio.mode === 'play') watched = studio.shots;
	});
	const calls = $derived(studio.mode === 'live' && studio.shots - watched >= 5);

	/** The buttons while the camera shows, or a picture being looked at. */
	const shooting = $derived.by((): Corner[] => {
		const live = studio.mode === 'live';
		const camera: Corner[] = [
			{
				name: 'ghost',
				spot: 'ghost',
				label: s.ghost,
				face: studio.ghost ? 'violet' : 'glass',
				glyph: studio.ghost ? 'ghost' : 'asleep',
				pressed: studio.ghost,
				press: () => (studio.ghost = !studio.ghost)
			}
		];
		if (studio.advanced)
			camera.unshift({
				name: 'tools',
				spot: 'tools',
				label: s.tools,
				icon: 'slidersHorizontal',
				...opens('tools')
			});
		if (studio.cameras > 1)
			camera.push({
				name: 'flip',
				spot: 'flip',
				label: s.flip,
				icon: 'switchCamera',
				disabled: studio.camera === 'starting',
				press: () => void studio.flip()
			});
		const picture: Corner[] = [
			{ name: 'hold', spot: 'tools', label: s.hold, icon: 'snowflake', ...opens('hold') },
			{
				name: 'carry',
				spot: 'ghost',
				label: s.carry,
				glyph: 'carry',
				moves: place.reel.gate === 'left' ? 'upended' : undefined,
				disabled: count < 2,
				...opens('carry')
			}
		];
		return [
			{ name: 'back', spot: 'back', label: s.back, icon: 'arrowLeft', href: home, press: onhome },
			...(live ? camera : studio.advanced ? picture : []),
			{
				name: 'play',
				spot: 'play',
				label: s.play,
				face: 'mint',
				glyph: 'play',
				moves: calls ? 'calls' : undefined,
				badge: count,
				disabled: count < 2,
				press: () => studio.play()
			},
			{
				name: 'bin',
				spot: 'bin',
				label: live ? s.removeLast : s.removeThis,
				icon: 'trash2',
				disabled: !count,
				press: () => studio.remove()
			}
		];
	});

	/** The three speeds, which children read without words, and the one after each. */
	const animals: Record<Speed, { icon: IconName; next: Speed }> = {
		slow: { icon: 'turtle', next: 'walk' },
		walk: { icon: 'footprints', next: 'fast' },
		fast: { icon: 'rabbit', next: 'slow' }
	};

	/** The buttons while the cartoon plays, or waits. */
	const watching = $derived.by((): Corner[] => {
		const { icon, next } = animals[studio.speed];
		const sounds: Corner = {
			name: 'sounds',
			spot: 'back',
			icon: studio.advanced ? 'music' : 'mic',
			...(studio.advanced || studio.sounds.voice
				? {
						label: studio.advanced ? s.mixer : s.voice,
						...opens('sounds', studio.sounded ? 'sun' : 'glass')
					}
				: { label: s.sounds.record.voice }),
			press: openSounds
		};
		return [
			...(records ? [sounds] : []),
			{
				name: 'speed',
				spot: 'ghost',
				label: `${s.speed}: ${s.speeds[studio.speed]}`,
				face: 'sun',
				icon,
				moves: `animal ${studio.speed}`,
				press: () => studio.setSpeed(next)
			},
			{
				name: 'play',
				spot: 'play',
				label: s.stop,
				face: 'mint',
				glyph: 'pause',
				press: () => studio.pause()
			},
			{
				name: 'video',
				spot: 'bin',
				label: s.save,
				face: 'white',
				icon: 'clapperboard',
				press: onvideo
			}
		];
	});
	const corners = $derived(studio.taking ? [] : aside ? watching : shooting);

	// The buttons that begin and end a recording give the focus to one another, since each is gone, or out of reach,
	// once it's pressed.
	let ender = $state<HTMLElement>();
	const around = $state<Record<string, HTMLElement | undefined>>({});
	const unfocused = () => {
		const now = document.activeElement;
		return now === document.body || Boolean(now?.closest('[inert]'));
	};
	const focus = (place?: HTMLElement) =>
		place?.querySelector('button')?.focus({ preventScroll: true });
	$effect(() => {
		if (!studio.taking || !ender || !unfocused()) return;
		focus(ender);
		return () => void tick().then(() => unfocused() && focus(around.sounds));
	});
</script>

<Reel
	{studio}
	t={s}
	{...place.reel}
	{tools}
	about={studio.mode === 'play' ? s.mixer : s.tools}
	{dial}
	carry={extra === 'carry'}
	bind:scrubbing
	onfilm={() => (asked = undefined)}
>
	{#if !aside}
		<ShutterButton
			{studio}
			t={s}
			size={place.sizes.shutter}
			nudge={!count && studio.camera === 'on'}
		/>
	{/if}
</Reel>

{#each corners as corner (corner.name)}
	{@const { x, y } = place.spots[corner.spot]}
	<div
		bind:this={around[corner.name]}
		class="corner absolute top-0 left-0"
		style:transform="translate({x}px, {y}px)"
		in:fade={quick}
	>
		<div class="absolute -translate-1/2">
			<ToyButton
				label={corner.label}
				size={corner.name === 'play' ? place.sizes.play : place.sizes.small}
				face={corner.face}
				pressed={corner.pressed}
				disabled={corner.disabled}
				href={corner.href}
				onclick={corner.press}
			>
				<span class="sign {corner.moves ?? ''}">
					{#if corner.glyph}<Glyph name={corner.glyph} />
					{:else if corner.icon}<Icon name={corner.icon} />{/if}
				</span>
			</ToyButton>
			{#if corner.badge}<span class="badge" aria-hidden="true">{corner.badge}</span>{/if}
		</div>
	</div>
{/each}

{#if studio.taking}
	<div
		bind:this={ender}
		class="absolute -translate-1/2"
		style:left="{place.spots.stop.x}px"
		style:top="{place.spots.stop.y}px"
		in:fade={quick}
	>
		<ShutterButton {studio} t={s} size={place.sizes.stop} />
	</div>
{/if}

<style>
	.sign {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
	}
	/* The film goes up and down past a gate that's beside the picture. */
	.upended {
		rotate: 90deg;
	}
	/* How many pictures the cartoon has, on the button that plays them. */
	.badge {
		position: absolute;
		top: -5px;
		right: -5px;
		min-width: 24px;
		padding: 0 6px;
		border: 2px solid var(--color-night);
		border-radius: 999px;
		color: var(--color-night);
		font-family: var(--font-display);
		font-size: 0.95rem;
		font-weight: 700;
		line-height: 20px;
		text-align: center;
		pointer-events: none;
		background: var(--color-sun);
	}
	@media (prefers-reduced-motion: no-preference) {
		.corner {
			transition: transform 0.45s cubic-bezier(0.3, 1.1, 0.4, 1);
		}
		.animal {
			animation: step 0.7s ease-in-out infinite alternate;
		}
		.animal.slow {
			animation-duration: 1.1s;
		}
		.animal.fast {
			animation-name: hop;
			animation-duration: 0.26s;
		}
		.calls {
			animation: call 2.6s ease-in-out infinite;
		}
	}
	@keyframes step {
		from {
			transform: rotate(-7deg);
		}
		to {
			transform: rotate(7deg);
		}
	}
	@keyframes hop {
		from {
			transform: translateY(3px);
		}
		to {
			transform: translateY(-4px);
		}
	}
	@keyframes call {
		0%,
		62%,
		100% {
			transform: none;
		}
		70% {
			transform: scale(1.14) rotate(-9deg);
		}
		79% {
			transform: scale(1.14) rotate(8deg);
		}
		88% {
			transform: scale(1.06) rotate(-4deg);
		}
	}
</style>
