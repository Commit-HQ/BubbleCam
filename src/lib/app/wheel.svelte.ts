// How the reel turns (Reel.svelte): under a finger, on from its push until it slows down, to a place, or round
// and round with a film that plays. A place is a picture of the film, counted from 0, and the one after the last
// picture is the camera's. The reel turns it on frame by frame and draws it where it is.

import { clamp } from '#lib/studio/geometry.ts';

/**
 * What slows a push down, in places a millisecond for each millisecond: a gentle one goes on by a picture or two,
 * a hard one through all of them.
 */
const friction = 18e-6;

/** How slowly a push runs when the next place at the gate stops it, in places a millisecond, and how fast at most. */
const crawl = 0.003;
const fastest = 0.06;

/** How close to a place is there. */
const near = 0.004;

export class Wheel {
	/** The place at the gate, or how far between two of them it is. */
	at = $state(0);
	/** Whether the first picture comes after the last, as while the film plays. */
	endless = $state(false);
	/** Where it's going, and how long that takes: about two thirds of the way in so many milliseconds. */
	#goal = 0;
	#pace = 1;
	/** How fast it runs on from a push, in places a millisecond, or 0 when it's going to a place. */
	#speed = 0;
	/** How many times the film has come round since it started to play, and the picture it showed last. */
	#rounds = 0;
	#shown = 0;

	/** Whether it's still on its way. */
	get turning() {
		return this.#speed !== 0 || this.at !== this.#goal;
	}

	/** The place it stops at, once that's known: a push may still go on. */
	get goal() {
		return this.#speed ? undefined : this.#goal;
	}

	/** Turns it to a place, slowly with a greater `pace`. */
	go(place: number, pace = 90) {
		this.#goal = place;
		this.#pace = pace;
		this.#speed = 0;
	}

	/** Lets it run on at the speed a finger left it with, and says whether that's enough for it to run. */
	push(speed: number) {
		if (Math.abs(speed) <= crawl) return false;
		this.#speed = clamp(-fastest, speed, fastest);
		return true;
	}

	/** Stops it where it is. */
	stop() {
		this.go(this.at);
	}

	/** Holds it where a finger has turned it to. Past either end it gives only a little. */
	pull(to: number, end: number) {
		const within = clamp(0, to, end);
		this.at = within + (to - within) * 0.3;
		this.stop();
	}

	/** Turns it on by so many milliseconds, and says whether it ran into an end, the first place or the last. */
	move(passed: number, end: number) {
		if (!this.#speed) {
			const left = this.#goal - this.at;
			if (Math.abs(left) < near) this.at = this.#goal;
			else this.at += left * (1 - Math.exp(-passed / this.#pace));
			return false;
		}
		const speed = this.#speed;
		const at = this.at + speed * passed;
		this.at = clamp(0, at, end);
		const ended = this.at !== at;
		this.#speed = Math.sign(speed) * Math.max(0, Math.abs(speed) - friction * passed);
		// The last of the push is enough for the place it's coming to.
		if (ended || Math.abs(this.#speed) < crawl)
			this.go(clamp(0, Math.round(this.at + this.#speed * 120), end), 100);
		return ended;
	}

	/** Turns it with a film of `count` pictures that plays, always forwards, to the picture it shows. */
	play(showing: number, count: number, pace = 45) {
		if (!this.endless) this.#rounds = 1;
		else if (showing < this.#shown) this.#rounds++;
		this.endless = true;
		this.#shown = showing;
		this.go(this.#rounds * count + showing, pace);
	}

	/** Counts the places of a film that has stopped playing from its first picture again. */
	unwind(count: number) {
		if (!this.endless) return;
		this.endless = false;
		this.at -= this.#rounds * count;
		this.stop();
	}
}
