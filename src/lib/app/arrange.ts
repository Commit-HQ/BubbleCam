// Where everything in the studio goes. The picture comes first: the reel is beside it or under it, whichever
// leaves the picture larger, and the buttons are in the corners the reel leaves. Part of the reel is past the
// screen's edge, so it can be a large one. While the film plays the reel rolls aside, the buttons close in on
// what's still seen of it, and the picture takes the room.
//
// What's open in the reel makes no difference here, so the picture never moves or shrinks for it.

import { clamp, fit, type Rect, type Size } from '#lib/studio/geometry.ts';
import type { Round } from './reel.ts';

/** How much of each of the screen's edges a notch, the round corners, or the device's own bar take. */
export type Insets = { top: number; right: number; bottom: number; left: number };

/** The screen as the studio has it. */
export type Room = Size & { insets: Insets };

type Point = { x: number; y: number };

/** The places for the buttons around the reel, by what's there while the camera shows. */
export type Spot = 'back' | 'tools' | 'ghost' | 'flip' | 'play' | 'bin';

export type Place = {
	picture: Rect;
	/** Whether the picture reaches the screen's edges, where round corners would only cut it. */
	square: boolean;
	reel: Round;
	/** How large the buttons are: the big one in the reel, the one that ends a recording, play, and the others. */
	sizes: { shutter: number; stop: number; play: number; small: number };
	/** The middle of each button around the reel, and of the one that ends a recording. */
	spots: Record<Spot | 'stop', Point>;
};

/**
 * The insets with the device held at an `angle`. An iPhone on its side gives both sides the notch's inset, though
 * the notch is on one of them: the other needs only a little room for the round corners.
 */
export function insetsAt(insets: Insets, angle: number): Insets {
	if (insets.left <= 20 || insets.left !== insets.right) return insets;
	if (angle === 90) return { ...insets, right: 12 };
	if (angle === 270 || angle === -90) return { ...insets, left: 12 };
	return insets;
}

/** The studio on this screen, for pictures of this shape, with the reel in full or rolled `aside`. */
export function arrange(room: Room, shape: Size, aside = false): Place {
	const area = ({ picture }: Place) => picture.width * picture.height;
	const lay = area(beside(room, shape, false)) > area(under(room, shape, false)) ? beside : under;
	return lay(room, shape, aside);
}

/** The largest picture of this shape in the middle of a space. */
function inside(space: Rect, shape: Size): Rect {
	const size = fit({ width: Math.max(80, space.width), height: Math.max(80, space.height) }, shape);
	return {
		x: space.x + (space.width - size.width) / 2,
		y: space.y + (space.height - size.height) / 2,
		...size
	};
}

/**
 * The reel on the right of the picture. A phone's bar at the bottom is in the middle of the edge, so neither the
 * picture nor the buttons in the corners make room for it.
 */
function beside({ width, height, insets }: Room, shape: Size, aside: boolean): Place {
	const wide = width - insets.left - insets.right;
	const tall = height - insets.top;
	const right = width - insets.right;
	const radius = clamp(110, height * 0.36, 180);
	const shutter = radius * 0.64;
	const small = clamp(40, height * 0.118, 56);
	const play = small + (aside ? 6 : 14);
	const stop = clamp(56, height * 0.19, 72);

	// The whole big button is on the screen, or, once the reel is aside, what the picture can spare, and never so
	// little that the buttons in its holes are cut off, or that two around it don't fit side by side.
	const whole = radius + shutter / 2 + 14;
	const least = Math.max(118, play + small + 18);
	const spare = wide - fit({ width: wide - least, height: tall }, shape).width;
	const seen = aside ? Math.min(spare, whole) : whole;
	const picture = inside(
		aside
			? { x: insets.left, y: insets.top, width: wide - seen, height: tall }
			: { x: insets.left + 8, y: insets.top + 4, width: wide - 8 - seen, height: tall - 8 },
		shape
	);

	const left = right - seen + 6;
	const top = insets.top + 7 + small / 2;
	const bottom = height - 11 - small / 2;
	const corner = right - 6 - small / 2;
	return {
		picture,
		square: aside && picture.height > height - 2,
		reel: { x: left + radius, y: insets.top + tall / 2, radius, gate: 'left' },
		sizes: { shutter, stop, play, small },
		spots: {
			back: { x: left + small / 2, y: top },
			tools: { x: left + small * 1.5 + 7, y: top },
			ghost: { x: corner, y: top },
			play: { x: left + play / 2, y: height - 11 - play / 2 },
			flip: { x: left + play + 7 + small / 2, y: bottom },
			bin: { x: corner, y: bottom },
			stop: { x: left + stop / 2, y: height - 11 - stop / 2 }
		}
	};
}

/** The reel under the picture. */
function under({ width, height, insets }: Room, shape: Size, aside: boolean): Place {
	const wide = width - insets.left - insets.right;
	const tall = height - insets.top - insets.bottom;
	const floor = height - insets.bottom;
	const x = insets.left + wide / 2;
	/** Whether the buttons stand in two columns beside the reel, as on a phone, where a row has no room. */
	const columns = wide < 840;
	const radius = clamp(110, Math.min(width * 0.34, height * 0.22), 170);
	const shutter = radius * 0.66;
	const small = width < 600 ? clamp(42, width * 0.123, 50) : 56;
	const play = small + (columns ? 8 : 18);
	const stop = columns ? 64 : 72;

	// As on the right of the picture, with room for a column of three buttons, or of two once the reel is aside.
	const whole = Math.max(radius + shutter / 2 + 14, columns ? 3 * small + 34 : 0);
	const least = columns ? Math.max(134, 2 * small + 34) : 116;
	const spare = tall - fit({ width: wide, height: tall - least }, shape).height;
	const seen = aside ? clamp(least, spare, 180) : whole;
	const picture = inside(
		aside
			? { x: insets.left, y: insets.top, width: wide, height: tall - seen }
			: { x: insets.left + 6, y: insets.top + 4, width: wide - 12, height: tall - seen - 8 },
		shape
	);
	const y = floor - seen + 6 + radius;
	const place = {
		picture,
		square: aside && picture.width > width - 2,
		reel: { x, y, radius, gate: 'top' as const },
		sizes: { shutter, stop, play, small }
	};

	if (columns) {
		const left = insets.left + 8 + small / 2;
		const right = width - insets.right - 8 - small / 2;
		const last = floor - 10 - small / 2;
		const between = aside ? seen - 20 - small : small + 11;
		const first = aside ? last - between : last - 2 * between;
		return {
			...place,
			spots: {
				back: { x: left, y: first },
				tools: { x: left, y: last - between },
				ghost: { x: left, y: last },
				bin: { x: right, y: first },
				flip: { x: right, y: last - between - 3 },
				play: { x: right - 2, y: last - 3 },
				stop: { x: width - insets.right - 8 - stop / 2, y: floor - seen + 12 + stop / 2 }
			}
		};
	}
	// In a row on both sides of the reel, and close to it once it's aside.
	const row = aside ? floor - seen / 2 + 4 : y;
	const before = x - radius - 28;
	const after = x + radius + 28;
	const second = before - small * 1.5 - 14;
	const third = after + play + 14 + small / 2;
	return {
		...place,
		spots: {
			back: { x: aside ? second : insets.left + 24 + small / 2, y: row },
			tools: { x: second, y: row },
			ghost: { x: before - small / 2, y: row },
			play: { x: after + play / 2, y: row },
			flip: { x: third, y: row },
			bin: { x: aside ? third : third + small + 14, y: row },
			stop: { x: after + stop / 2, y: row }
		}
	};
}
