import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { speedOf, speeds, Studio } from './studio.svelte.ts';

it('reads a film’s speed as the nearest a child can pick', () => {
	expect(speedOf(speeds.slow)).toBe('slow');
	expect(speedOf(speeds.walk)).toBe('walk');
	expect(speedOf(speeds.fast)).toBe('fast');
	expect(speedOf(1)).toBe('slow');
	expect(speedOf(7)).toBe('walk');
	expect(speedOf(24)).toBe('fast');
});

// The order in which the studio opens and closes the camera and the microphone is easy to get wrong, and matters
// most on a phone, which doesn't always keep both going when they're opened one after the other. A stand-in for
// the browser keeps count of what the studio asks for and what it leaves open.
describe('the camera and the microphone', () => {
	let studio: Studio;
	/** What was asked for, in order, and what's open. */
	let asked: string[];
	let open: Set<{ kind: string }>;
	/** Settles before a request is answered: at once, unless a test has it wait and then fail. */
	let answer: () => Promise<void>;
	let fail: () => void;

	const opened = () => [...open].map(({ kind }) => kind);
	const settled = () => new Promise((resolve) => setTimeout(resolve));

	async function getUserMedia({ audio, video }: MediaStreamConstraints) {
		const kinds = [...(video ? ['camera'] : []), ...(audio ? ['microphone'] : [])];
		asked.push(kinds.join(' and '));
		await answer();
		const tracks = kinds.map((kind) => {
			const track = { kind, stop: () => open.delete(track), getSettings: () => ({}) };
			open.add(track);
			return track;
		});
		const only = (kind: string) => tracks.filter((track) => track.kind === kind);
		return {
			getTracks: () => tracks,
			getVideoTracks: () => only('camera'),
			getAudioTracks: () => only('microphone'),
			removeTrack() {}
		};
	}

	/** Has the next request wait until it's failed, and those after it answered at once. */
	function holdNext() {
		answer = () => {
			answer = async () => {};
			return new Promise((_, reject) => {
				fail = () => reject(new DOMException('Given up', 'AbortError'));
			});
		};
	}

	beforeEach(async () => {
		asked = [];
		open = new Set();
		answer = async () => {};
		vi.stubGlobal('navigator', {
			mediaDevices: { getUserMedia, enumerateDevices: async () => [] }
		});
		vi.stubGlobal(
			'MediaRecorder',
			class {
				static isTypeSupported = () => true;
				state = 'inactive';
				constructor(readonly stream: MediaStream) {}
			}
		);
		vi.stubGlobal('requestAnimationFrame', vi.fn());
		vi.stubGlobal('cancelAnimationFrame', vi.fn());
		studio = new Studio();
		studio.attach(
			{
				videoWidth: 1280,
				videoHeight: 720,
				play: async () => {},
				addEventListener() {}
			} as unknown as HTMLVideoElement,
			{} as HTMLCanvasElement,
			{} as HTMLCanvasElement
		);
		studio.frames = ['one', 'two'].map((id) => ({ id, thumb: undefined }));
		await studio.startCamera();
	});

	afterEach(() => {
		studio.close();
		vi.unstubAllGlobals();
	});

	it('keeps the camera closed while a sound is recorded, and opens it on the way back', async () => {
		await studio.record();
		await studio.flip();
		expect(studio.counting).toBe(3);
		expect(opened()).toEqual(['microphone']);
		studio.live();
		await settled();
		expect(opened()).toEqual(['camera']);
	});

	it('gives a recording up in the background without asking for the camera', async () => {
		await studio.record();
		asked = [];
		studio.hide();
		await settled();
		expect([studio.mode, studio.camera]).toEqual(['live', 'off']);
		expect([asked, opened()]).toEqual([[], []]);
	});

	it('pays no attention to a camera that fails after it was given up', async () => {
		holdNext();
		const start = studio.startCamera();
		await settled();
		studio.hide();
		fail();
		await start;
		expect(studio.camera).toBe('off');
	});

	it('counts down to a sound whatever becomes of the camera and microphone it closed', async () => {
		holdNext();
		const listening = studio.setTrigger('clap');
		await settled();
		await studio.record();
		fail();
		await listening;
		expect([studio.counting, studio.trigger]).toEqual([3, 'clap']);
		expect(opened()).toEqual(['microphone']);
	});

	it('gives up a sound that is being counted down to at the big button, and plays on', async () => {
		await studio.record();
		studio.press();
		await settled();
		expect([studio.mode, studio.taking, studio.counting]).toEqual(['play', undefined, 0]);
		expect(opened()).toEqual([]);
	});

	it('stops the film at the picture it shows, and goes back to the camera at the big button', async () => {
		studio.play();
		studio.showing = 1;
		studio.pause();
		expect([studio.mode, studio.selected]).toEqual(['review', 1]);
		studio.press();
		expect(studio.mode).toBe('live');
	});

	it('plays nothing once it has closed', async () => {
		studio.play();
		studio.close();
		await studio.saved();
		expect(requestAnimationFrame).not.toHaveBeenCalled();
	});
});
