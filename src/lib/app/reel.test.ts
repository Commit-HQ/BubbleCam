import { describe, expect, it } from 'vitest';
import { apart, facingOf, gateOf, holes, holesOf, reach, rim, socketsOf, stepAt } from './reel.ts';

/** The reels there are, from the smallest phone's to a tablet's. */
const radii = [110, 119, 140, 170, 180];

describe('the holes', () => {
	it('hold the pictures side by side within the reel', () => {
		for (const radius of radii) {
			const { size, ring, step } = holesOf(radius);
			expect(ring + size / 2).toBeLessThan(radius);
			expect(2 * ring * Math.sin(step / 2)).toBeGreaterThan(size);
			expect(step * holes).toBeCloseTo(2 * Math.PI);
		}
	});

	it('hold six buttons a finger can press, clear of each other and of the scale', () => {
		for (const radius of radii) {
			const { size, ring, step } = socketsOf(radius);
			expect(size).toBeGreaterThanOrEqual(44);
			expect(2 * ring * Math.sin(step / 2)).toBeGreaterThan(size);
			expect(ring + size / 2).toBeLessThan(radius - rim);
			// All six are on the half of the reel that faces the picture, or a little past it.
			expect(2.5 * step).toBeLessThan(1.35 * (Math.PI / 2));
		}
	});
});

it('has its gate on the side of the picture', () => {
	const reel = { x: 700, y: 195, radius: 140 };
	const { size, ring } = holesOf(140);
	const beside = gateOf({ ...reel, gate: 'left' });
	expect(beside.x + size / 2).toBeCloseTo(700 - ring);
	expect(beside.y + size / 2).toBeCloseTo(195);
	const under = gateOf({ ...reel, gate: 'top' });
	expect(under.x + size / 2).toBeCloseTo(700);
	expect(under.y + size / 2).toBeCloseTo(195 - ring);
	// The later pictures come after it: below one on the left, right of one on top.
	const next = (gate: 'left' | 'top') => {
		const { facing, way } = facingOf(gate);
		return [Math.cos(facing + way * 0.1), Math.sin(facing + way * 0.1)];
	};
	expect(next('left')[1]).toBeGreaterThan(0);
	expect(next('top')[0]).toBeGreaterThan(0);
});

it('measures from one angle to another the shorter way round', () => {
	expect(apart(3, -3)).toBeCloseTo(2 * Math.PI - 6);
	expect(apart(-3, 3)).toBeCloseTo(6 - 2 * Math.PI);
	expect(apart(0.2, 0.5)).toBeCloseTo(0.3);
});

it('finds the scale’s step under a finger, and none far from it', () => {
	expect([-reach, 0, reach].map((angle) => stepAt(angle, 20))).toEqual([0, 10, 20]);
	expect(stepAt(-reach * 1.1, 20)).toBe(0);
	expect(stepAt(reach * 1.1, 20)).toBe(20);
	expect(stepAt(Math.PI, 20)).toBeUndefined();
});
