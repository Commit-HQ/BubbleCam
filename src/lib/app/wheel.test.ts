import { beforeEach, expect, it } from 'vitest';
import { Wheel } from './wheel.svelte.ts';

let wheel: Wheel;
beforeEach(() => (wheel = new Wheel()));

/** Turns the wheel frame by frame until it rests, and gives the places it went through and its knocks. */
function rest(end = 20) {
	const places = [wheel.at];
	let knocks = 0;
	for (let frame = 0; wheel.turning; frame++) {
		if (frame > 2000) throw new Error('It never rests');
		if (wheel.move(16, end)) knocks++;
		places.push(wheel.at);
	}
	return { places, knocks };
}

it('turns to a place and rests exactly there', () => {
	wheel.go(7);
	const { places } = rest();
	expect(wheel.at).toBe(7);
	expect(places).toEqual([...places].sort((a, b) => a - b));
});

it('runs on from a push, slows down, and stops at a picture', () => {
	wheel.pull(3, 20);
	expect(wheel.push(0.012)).toBe(true);
	expect(wheel.goal).toBeUndefined();
	const { knocks } = rest();
	expect(knocks).toBe(0);
	expect(wheel.at).toBe(wheel.goal);
	expect(Number.isInteger(wheel.at)).toBe(true);
	expect(wheel.at).toBeGreaterThan(4);
	expect(wheel.at).toBeLessThan(12);
});

it('takes a finger that has all but stopped for one that has', () => {
	wheel.pull(3.2, 20);
	expect(wheel.push(0.001)).toBe(false);
	expect(wheel.turning).toBe(false);
});

it('stops at either end of the film with one knock', () => {
	wheel.pull(18, 20);
	wheel.push(1);
	expect(rest().knocks).toBe(1);
	expect(wheel.at).toBe(20);
	wheel.push(-1);
	expect(rest(20).knocks).toBe(1);
	expect(wheel.at).toBe(0);
});

it('gives only a little past an end', () => {
	wheel.pull(22, 20);
	expect(wheel.at).toBeCloseTo(20.6);
	wheel.pull(-2, 20);
	expect(wheel.at).toBeCloseTo(-0.6);
	wheel.pull(11.5, 20);
	expect(wheel.at).toBe(11.5);
});

it('turns forwards all the while a film plays, and then counts from its first picture again', () => {
	const count = 3;
	// From the camera's place, after the last picture, which is where the first one is once it goes round.
	wheel.pull(count, count);
	let before = wheel.at;
	for (const showing of [0, 1, 2, 0, 1, 2, 0, 1]) {
		wheel.play(showing, count);
		rest();
		expect(wheel.at % count).toBe(showing);
		expect(wheel.at).toBeGreaterThanOrEqual(before);
		before = wheel.at;
	}
	wheel.unwind(count);
	expect([wheel.at, wheel.endless, wheel.turning]).toEqual([1, false, false]);
	// The next time it plays, it starts over.
	wheel.play(0, count);
	expect(wheel.goal).toBe(count);
});
