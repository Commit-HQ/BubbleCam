// The studio's little sounds, made on the spot with Web Audio rather than played from files: a camera's click
// for each picture, a soap bubble's pop when one is deleted, a tick for each second of the self-timer, and the
// reel's notches. A film's sounds play through the same output, each as loud as it was set, so they need no tap
// of their own to be heard. Phones on silent stay quiet in Safari, which otherwise plays Web Audio regardless,
// and the sounds mix with, rather than stop, music playing nearby. Sounds are a nicety: anything that goes wrong
// is ignored. Browser-only.

let context: AudioContext | undefined;
let noise: AudioBuffer | undefined;
let quiet = false;

/** Turns the sounds off or on, as a grown-up set them. The buzz stays: it's felt, not heard. */
export function mute(off: boolean) {
	quiet = off;
}

/** Safari's say in how the page's sound sits beside other sound, which other browsers don't have. */
const session = () => (navigator as Navigator & { audioSession?: { type: string } }).audioSession;

/** Whether the microphone is to be heard (`listen`), which the first sound mustn't undo. */
let listening = false;

/** The page's sound output, made on the first tap, as browsers require. */
export function soundContext() {
	if (!context) {
		const safari = session();
		if (safari) safari.type = listening ? 'play-and-record' : 'ambient';
		context = new AudioContext();
	}
	// Safari also stops it for a phone call or when the microphone opens, which isn't "suspended" by name.
	if (context.state !== 'running') void context.resume().catch(() => {});
	return context;
}

/** Gets the sound ready during a tap, so a voice can play a moment later, when it has been read. */
export function wake() {
	try {
		soundContext();
	} catch {
		// Silence is fine.
	}
}

/**
 * Lets the microphone be heard while a voice is recorded or a clap is listened for, and goes back to sounds
 * that mix with others after: Safari gives the microphone nothing while the page only plays along.
 */
export function listen(on: boolean) {
	listening = on;
	try {
		const safari = session();
		if (safari) safari.type = on ? 'play-and-record' : 'ambient';
	} catch {
		// Other browsers listen anyway.
	}
}

/** A film's voice, decoded for playing. */
export async function decodeVoice(voice: Blob): Promise<AudioBuffer | undefined> {
	try {
		return await soundContext().decodeAudioData(await voice.arrayBuffer());
	} catch {
		return undefined;
	}
}

/** A film's sounds as they play, by name: where each comes from, and the knob for how loud it is. */
const speaking = new Map<string, { source: AudioBufferSourceNode; gain: GainNode }>();

/**
 * Plays a film's sounds together from their start, in place of any that are playing, each as loud as its
 * `volume`, from 0 to 1: on the page, or into `recording`, for a video that's recorded as the film plays.
 * Turning the sounds off leaves them on.
 */
export function speak(
	sounds: { name: string; sound: AudioBuffer; volume: number }[],
	recording?: AudioNode
) {
	hush();
	try {
		const output = soundContext();
		// The same instant for all of them, so they stay in step with each other.
		const start = output.currentTime;
		for (const { name, sound, volume } of sounds) {
			const source = output.createBufferSource();
			source.buffer = sound;
			const gain = output.createGain();
			gain.gain.value = volume;
			source.connect(gain).connect(recording ?? output.destination);
			source.start(start);
			speaking.set(name, { source, gain });
		}
	} catch {
		// Silence is fine.
	}
}

/** Makes one of the sounds that are playing louder or quieter, without a click. */
export function turn(name: string, volume: number) {
	try {
		const playing = speaking.get(name);
		if (playing && context) playing.gain.gain.setTargetAtTime(volume, context.currentTime, 0.02);
	} catch {
		// It's as loud as it was.
	}
}

/** Stops the sounds, or the one named. */
export function hush(name?: string) {
	for (const [playing, { source }] of speaking) {
		if (name !== undefined && playing !== name) continue;
		try {
			source.stop();
		} catch {
			// It had ended by itself.
		}
		speaking.delete(playing);
	}
}

/** A short burst of white noise, the stuff a shutter's click is made of. */
function noiseOf(audio: AudioContext) {
	if (noise) return noise;
	noise = audio.createBuffer(1, Math.round(audio.sampleRate * 0.08), audio.sampleRate);
	const samples = noise.getChannelData(0);
	for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
	return noise;
}

/** One part of the click, `at` seconds from now: noise through a band of `pitch` hertz, gone in `length` seconds. */
function burst(audio: AudioContext, at: number, pitch: number, length: number, volume: number) {
	const source = audio.createBufferSource();
	source.buffer = noiseOf(audio);
	const band = audio.createBiquadFilter();
	band.type = 'bandpass';
	band.frequency.value = pitch;
	band.Q.value = 0.9;
	const gain = audio.createGain();
	const start = audio.currentTime + at;
	gain.gain.setValueAtTime(0.0001, start);
	gain.gain.exponentialRampToValueAtTime(volume, start + 0.003);
	gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
	source.connect(band).connect(gain).connect(audio.destination);
	source.start(start);
	source.stop(start + length + 0.02);
}

/** “Ka-chick”: the shutter opening, then closing. */
export function click() {
	if (quiet) return;
	try {
		const sound = soundContext();
		burst(sound, 0, 2600, 0.035, 0.55);
		burst(sound, 0.055, 4200, 0.045, 0.4);
	} catch {
		// Silence is fine.
	}
}

/**
 * A tone of `pitch` hertz, or one that slides from there `to` another pitch: as loud as `volume` after `rise`
 * seconds, and gone after `length`. A triangle's wave sounds harder than a sine's.
 */
function tone(
	pitch: number,
	rise: number,
	length: number,
	volume: number,
	to = pitch,
	wave: OscillatorType = 'sine'
) {
	if (quiet) return;
	try {
		const sound = soundContext();
		const start = sound.currentTime;
		const source = sound.createOscillator();
		source.type = wave;
		source.frequency.setValueAtTime(pitch, start);
		source.frequency.exponentialRampToValueAtTime(to, start + 0.09);
		const gain = sound.createGain();
		gain.gain.setValueAtTime(0.0001, start);
		gain.gain.exponentialRampToValueAtTime(volume, start + rise);
		gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
		source.connect(gain).connect(sound.destination);
		source.start(start);
		source.stop(start + length + 0.02);
	} catch {
		// Silence is fine.
	}
}

/** A bubble's pop: a quick fall in pitch. */
export const pop = () => tone(900, 0.008, 0.12, 0.35, 160);

/** A soft tick for each second the self-timer counts down. */
export const tick = () => tone(1100, 0.005, 0.07, 0.2);

/**
 * The turning reel: a notch for each picture that passes, and a knock where the film ends. They're silent while
 * the microphone listens, which would take them for a clap.
 */
export const notch = () => {
	if (!listening) tone(1500, 0.001, 0.02, 0.12, 1500, 'triangle');
};
export const knock = () => {
	if (!listening) tone(320, 0.001, 0.09, 0.3, 320, 'triangle');
};

/** A tiny buzz on phones that can, felt more than heard. */
export function tap() {
	try {
		navigator.vibrate?.(12);
	} catch {
		// Not every device buzzes.
	}
}
