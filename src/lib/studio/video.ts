// Making a film into a video file to save or share. A worker encodes it faster than it plays (video.worker.ts).
// A browser that can't encode video there, such as Safari before 16.4, or can't encode the film's sound, records
// the film as it plays on a canvas instead, with MediaRecorder, which takes as long as the film. A film's
// sounds go in as one, mixed as loud as each was set. Browser-only.

import { soundsOf, type Film } from './films.ts';
import { decode } from './decode.ts';
import type { Quality } from './settings.ts';
import { decodeVoice, hush, soundContext, speak } from './sound.ts';
import { timeline, type Turn } from './timeline.ts';
import { firstRecorded, mixSamples, voiceRate, voiceSamples } from './voice.ts';
import type { VideoJob, VideoReply } from './video.worker.ts';

export type Video = { blob: Blob; extension: 'mp4' | 'webm' };

type Making = {
	/** How many times the video plays the film: once, unless a grown-up chose more. */
	loops: number;
	/** Called as each picture is done, with how many are, of the film's pictures times `loops`. */
	progress: (done: number) => void;
	/** A canvas on the page, which the film plays on if it has to be recorded as it plays. */
	canvas: HTMLCanvasElement;
	signal: AbortSignal;
	/** How finely the video is encoded: "normal" unless a grown-up chose otherwise. */
	quality: Quality;
};

/** What a recorded video may weigh, in bits a second, where the browser's recorder makes it. */
const recordedBits: Record<Quality, number> = {
	small: 2_500_000,
	normal: 5_000_000,
	high: 10_000_000
};

/** The kinds of video a browser's recorder may write, MP4 before WebM. */
const recordedTypes = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];

export async function makeVideo(film: Film, making: Making): Promise<Video> {
	const turns = timeline(film, making.loops);
	const encoded = await encode(film, turns, making);
	return encoded ?? record(film, turns, making);
}

const videoOf = (blob: Blob): Video => ({
	blob,
	extension: blob.type.includes('mp4') ? 'mp4' : 'webm'
});

/** Encodes in a worker, or resolves undefined where the browser can't. */
async function encode(film: Film, turns: Turn[], { progress, signal, quality, loops }: Making) {
	if (typeof Worker !== 'function') return undefined;
	// A sound that can't be read is left out, rather than the video not being made.
	const sounds = await Promise.all(
		soundsOf(film).map(async ({ sound, volume }) => ({
			samples: await voiceSamples(sound).catch(() => new Float32Array()),
			volume
		}))
	);
	const samples = mixSamples(sounds);
	signal.throwIfAborted();
	return new Promise<Video | undefined>((resolve, reject) => {
		const worker = new Worker(new URL('./video.worker.ts', import.meta.url), { type: 'module' });
		const end = () => {
			worker.terminate();
			signal.removeEventListener('abort', abort);
		};
		const abort = () => {
			end();
			reject(signal.reason);
		};
		signal.addEventListener('abort', abort);
		// A worker that can't start, such as a module worker in an older browser, leaves recording.
		worker.onerror = () => {
			end();
			resolve(undefined);
		};
		worker.onmessage = ({ data }: MessageEvent<VideoReply>) => {
			if (data.type === 'progress') return progress(data.done);
			end();
			if (data.type === 'done') resolve(videoOf(new Blob([data.buffer], { type: data.mime })));
			else if (data.type === 'unsupported') resolve(undefined);
			else reject(new Error(data.error));
		};
		const job: VideoJob = {
			turns,
			width: film.width,
			height: film.height,
			fps: film.fps,
			quality,
			loops,
			voice: samples && { samples, rate: voiceRate }
		};
		worker.postMessage(job, samples ? [samples.buffer] : []);
	});
}

/** Plays the film on the page's canvas once, recording it, in real time. */
async function record(
	film: Film,
	turns: Turn[],
	{ progress, canvas, signal, quality, loops }: Making
): Promise<Video> {
	const type = firstRecorded(recordedTypes);
	if (!type || typeof canvas.captureStream !== 'function') {
		throw new Error('This browser makes no video');
	}
	canvas.width = film.width;
	canvas.height = film.height;
	const context = canvas.getContext('2d')!;
	const draw = (picture: ImageBitmap | null) => {
		if (!picture) return;
		context.drawImage(picture, 0, 0, film.width, film.height);
		picture.close();
	};
	let next = decode(turns[0].id);
	draw(await next);
	const stream = canvas.captureStream(film.fps);
	// The film's sounds play into the recording, from their start in each round of the film.
	const sounds = (
		await Promise.all(
			soundsOf(film).map(async ({ layer, sound, volume }) => {
				const decoded = volume > 0 && (await decodeVoice(sound));
				return decoded ? [{ name: layer, sound: decoded, volume }] : [];
			})
		)
	).flat();
	const heard = sounds.length ? soundContext().createMediaStreamDestination() : undefined;
	if (heard) stream.addTrack(heard.stream.getAudioTracks()[0]);
	const round = turns.length / loops;
	const recorder = new MediaRecorder(stream, {
		mimeType: type,
		videoBitsPerSecond: recordedBits[quality]
	});
	const chunks: Blob[] = [];
	recorder.ondataavailable = ({ data }) => data.size && chunks.push(data);
	const stopped = new Promise((resolve) => (recorder.onstop = resolve));
	recorder.start();
	try {
		const step = 1000 / film.fps;
		const start = performance.now();
		let shown = 0;
		for (let index = 0; index < turns.length; index++) {
			if (index > 0) draw(await next);
			if (index + 1 < turns.length) next = decode(turns[index + 1].id);
			if (heard && index % round === 0) speak(sounds, heard);
			progress(index + 1);
			shown += turns[index].turns;
			// Wait for the picture's turns to end, measured from the start so delays don't add up.
			await new Promise((resolve) =>
				setTimeout(resolve, Math.max(0, start + shown * step - performance.now()))
			);
			signal.throwIfAborted();
		}
	} finally {
		hush();
		recorder.stop();
		await stopped;
		for (const track of stream.getTracks()) track.stop();
	}
	return videoOf(new Blob(chunks, { type: type.split(';')[0] }));
}

/** The name a film's video is saved under, such as “bubblecam-cartoon-2026-11-02-1530.mp4”. */
export function fileName(base: string, film: Film, video: Video) {
	const date = new Date(film.created);
	const pad = (part: number) => String(part).padStart(2, '0');
	const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
	return `${base}-${day}-${pad(date.getHours())}${pad(date.getMinutes())}.${video.extension}`;
}

/** Whether this device can hand a video to another app, such as the photo library or a messaging app. */
export function canShare(file: File) {
	try {
		return (
			typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] }) === true
		);
	} catch {
		return false;
	}
}
