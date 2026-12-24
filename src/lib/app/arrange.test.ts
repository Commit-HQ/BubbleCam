import { describe, expect, it } from 'vitest';
import { arrange, insetsAt, type Place, type Room, type Spot } from './arrange.ts';

const room = (width: number, height: number, insets = {}): Room => ({
	width,
	height,
	insets: { top: 0, right: 0, bottom: 0, left: 0, ...insets }
});

/** The screens a cartoon is shot on, with and without a browser's bars and a notch. */
const rooms = {
	'a phone on its side': room(844, 390),
	'the same in a browser': room(844, 331),
	'the same with a notch': room(844, 390, { left: 47, right: 12, bottom: 21 }),
	'a small phone on its side': room(667, 375),
	'the smallest phone on its side': room(568, 320),
	'a phone upright': room(390, 844),
	'the same in a browser, upright': room(390, 664),
	'the same with a notch, upright': room(390, 844, { top: 47, bottom: 34 }),
	'a small phone upright': room(360, 640),
	'the smallest phone upright': room(320, 568),
	'a small tablet on its side': room(1024, 768),
	'a small tablet upright': room(744, 1133, { top: 24, bottom: 20 }),
	'the smallest tablet upright': room(600, 960),
	'a tablet on its side': room(1180, 820, { top: 24, bottom: 20 }),
	'a tablet upright': room(820, 1180, { top: 24, bottom: 20 }),
	'an Android tablet': room(1280, 800),
	'a small window': room(800, 600),
	'a computer': room(1440, 900),
	'a large screen': room(2560, 1300)
};

/** What a film can look like: lying or standing, from a phone's camera or an older tablet's. */
const shapes = [
	{ width: 1280, height: 720 },
	{ width: 720, height: 1280 },
	{ width: 1280, height: 960 },
	{ width: 960, height: 1280 }
];

/** The buttons there are at once: all of them while the camera shows, and fewer around a reel that's aside. */
const around: Spot[] = ['back', 'tools', 'ghost', 'flip', 'play', 'bin'];
const asideAround: Spot[] = ['back', 'ghost', 'play', 'bin'];

type Circle = { name: string; x: number; y: number; r: number };
const circles = ({ spots, sizes }: Place, names: Spot[]): Circle[] =>
	names.map((name) => ({
		name,
		...spots[name],
		r: (name === 'play' ? sizes.play : sizes.small) / 2
	}));

/** How far a circle's edge is from a picture's, or below zero where it's over it. */
function clearOf({ picture }: Place, { x, y, r }: Circle) {
	const beside = Math.max(picture.x - x, 0, x - picture.x - picture.width);
	const under = Math.max(picture.y - y, 0, y - picture.y - picture.height);
	return Math.hypot(beside, under) - r;
}

const every = Object.entries(rooms).flatMap(([name, room]) =>
	shapes.flatMap((shape) =>
		[false, true].map((aside) => ({
			name: `${name}, ${shape.width}×${shape.height}${aside ? ', aside' : ''}`,
			room,
			aside,
			place: arrange(room, shape, aside)
		}))
	)
);

describe('on every screen', () => {
	it('shows the whole picture, with nothing over it', () => {
		for (const { name, room, aside, place } of every) {
			const { picture, reel, sizes, spots } = place;
			expect(picture.x, name).toBeGreaterThanOrEqual(room.insets.left);
			expect(picture.y, name).toBeGreaterThanOrEqual(room.insets.top);
			expect(picture.x + picture.width, name).toBeLessThanOrEqual(room.width - room.insets.right);
			expect(picture.y + picture.height, name).toBeLessThanOrEqual(room.height);
			const over = [
				{ name: 'the reel', x: reel.x, y: reel.y, r: reel.radius },
				{ name: 'the end of a recording', ...spots.stop, r: sizes.stop / 2 },
				...circles(place, aside ? asideAround : around)
			];
			// The button that ends a recording is there only while the film plays.
			for (const circle of over.filter(({ name }) => aside || name !== 'the end of a recording'))
				expect(clearOf(place, circle), `${circle.name}: ${name}`).toBeGreaterThanOrEqual(0);
		}
	});

	it('has every button on the screen, large enough for a finger and clear of the others', () => {
		for (const { name, room, aside, place } of every) {
			const buttons = circles(place, aside ? asideAround : around);
			for (const [index, { name: button, x, y, r }] of buttons.entries()) {
				const which = `${button}: ${name}`;
				// The reach of a small one is 3 pixels more on each side (ToyButton.svelte).
				expect(2 * r + 6, which).toBeGreaterThanOrEqual(44);
				expect(x - r, which).toBeGreaterThanOrEqual(room.insets.left);
				expect(x + r, which).toBeLessThanOrEqual(room.width - room.insets.right);
				expect(y - r, which).toBeGreaterThanOrEqual(room.insets.top);
				// The bar at the bottom is in the middle of the edge, and only the buttons under a picture are near it.
				const floor = place.reel.gate === 'top' ? room.height - room.insets.bottom : room.height;
				expect(y + r, which).toBeLessThanOrEqual(floor);
				for (const other of buttons.slice(index + 1))
					expect(
						Math.hypot(x - other.x, y - other.y) - r - other.r,
						`${other.name} and ${which}`
					).toBeGreaterThanOrEqual(6);
			}
		}
	});

	it('gives the picture more room once the reel is aside', () => {
		for (const room of Object.values(rooms))
			for (const shape of shapes)
				expect(arrange(room, shape, true).picture.width).toBeGreaterThan(
					arrange(room, shape).picture.width
				);
	});
});

it('puts the reel where the picture is larger', () => {
	const gate = (width: number, height: number, shape = shapes[0]) =>
		arrange(room(width, height), shape).reel.gate;
	expect(gate(844, 390)).toBe('left');
	expect(gate(844, 390, shapes[1])).toBe('left');
	expect(gate(390, 844)).toBe('top');
	expect(gate(390, 844, shapes[1])).toBe('top');
	expect(gate(1180, 820)).toBe('top');
	expect(gate(820, 1180, shapes[1])).toBe('left');
});

it('keeps clear of a notch only on the side that has it', () => {
	const insets = { top: 0, right: 47, bottom: 21, left: 47 };
	expect(insetsAt(insets, 90)).toEqual({ ...insets, right: 12 });
	expect(insetsAt(insets, 270)).toEqual({ ...insets, left: 12 });
	expect(insetsAt(insets, -90)).toEqual({ ...insets, left: 12 });
	const upright = { top: 47, right: 0, bottom: 34, left: 0 };
	expect(insetsAt(upright, 0)).toEqual(upright);
});
