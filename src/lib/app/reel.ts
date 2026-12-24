// The reel's sums (Reel.svelte): where its holes are, the amounts it turns besides the film, and the buttons that
// sit in its holes in the film's place. Angles are in radians, clockwise on the screen from its right.

import type { IconName } from '#lib/components/Icon.svelte';
import { clamp, type Rect } from '#lib/studio/geometry.ts';

/** Where the reel is on the screen: its middle, its radius, and its gate, the side of it that faces the picture. */
export type Round = { x: number; y: number; radius: number; gate: 'left' | 'top' };

/** An amount the reel turns, shown as a scale along its rim: how far along its steps it is, from 0 to `most`. */
export type Dial = {
	label: string;
	/** The amount in words. */
	text: string;
	at: number;
	most: number;
	/** Whether the amount is written over the picture at the gate, as where no button in the reel shows it. */
	written?: boolean;
	/** Whether it only shows how far a sound's recording is, in red, and can't be turned. */
	records?: boolean;
	set: (step: number) => void;
	/** The finger has let go, so what it set can be kept. */
	keep?: () => void;
};

/** A button in one of the reel's holes. */
export type Tool = {
	name: string;
	label: string;
	icon: IconName;
	/** Which hole it's in, counted from the gate: before it below zero, after it above. */
	place: number;
	/** What's written in the hole instead of the icon. */
	text?: string;
	/** How strongly the icon shows, where that's what the button is about. */
	strength?: number;
	face?: 'sky' | 'sun' | 'coral';
	pressed?: boolean;
	/** Whether it's what the reel turns now: the yellow ring is around it. */
	held?: boolean;
	/** Whether a red dot says that a press records. */
	records?: boolean;
	press: () => void;
};

/** The angle of the gate, and which way round the later pictures are: below a gate on the left, right of one on top. */
export const facingOf = (gate: Round['gate']) =>
	gate === 'left'
		? ({ facing: Math.PI, way: -1 } as const)
		: ({ facing: -Math.PI / 2, way: 1 } as const);

/** How many pictures are around the reel. */
export const holes = 12;

/** The pictures' holes: how large they are, how far from the reel's middle, and the angle between two of them. */
export function holesOf(radius: number) {
	const size = radius * 0.36;
	return { size, ring: radius * 0.955 - size / 2, step: (2 * Math.PI) / holes };
}

/**
 * The holes for buttons: closer to the middle than the pictures', which leaves the rim for the scale, and never
 * smaller than a finger needs, so on a small reel they're further apart.
 */
export function socketsOf(radius: number) {
	const size = Math.max(44, radius * 0.33);
	const ring = radius - Math.max(17, radius * 0.13) - size / 2;
	return { size, ring, step: 2 * Math.asin((size + 4) / (2 * ring)) };
}

/** The hole at the gate, on the screen: where a picture just taken lands. */
export function gateOf({ x, y, radius, gate }: Round): Rect {
	const { size, ring } = holesOf(radius);
	const { facing } = facingOf(gate);
	return {
		x: x + Math.cos(facing) * ring - size / 2,
		y: y + Math.sin(facing) * ring - size / 2,
		width: size,
		height: size
	};
}

/** How far the scale reaches to either side of the gate, as an angle. */
export const reach = 1.26;

/** Where the scale is, from the reel's edge inwards, in pixels. */
export const rim = 8;

/** How far it is from one angle to another, the shorter way round. */
export const apart = (from: number, to: number) =>
	Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** The step of a scale of `most` steps that's at an angle from the gate, or undefined where there's no scale. */
export function stepAt(angle: number, most: number) {
	const along = angle / reach;
	// A finger that comes down just past an end means the end.
	if (Math.abs(along) > 1.2) return undefined;
	return Math.round(clamp(0, (along + 1) / 2, 1) * most);
}
