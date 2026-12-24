// The reel as it's drawn, on a canvas, at one moment of its turning (Reel.svelte): the wheel, the film's pictures
// in its holes or the dark holes of the buttons that take their place, the scale along its rim, and the yellow
// ring around whatever it turns. The buttons themselves are the page's own, over the canvas. Browser-only.

import { clamp } from '#lib/studio/geometry.ts';
import { facingOf, holes, holesOf, reach, rim, socketsOf, type Dial, type Round } from './reel.ts';

/** Room around the wheel on its canvas, in pixels, for the ring at the gate. */
export const edge = 14;

/** The studio's colours (app.css), and the wheel's own violets. */
const sun = '#ffc54d';
const sky = '#3fb8ff';
const coral = '#ff5a5f';
const night = '#14132c';
const dark = '#1b1940';
const empty = '#100f26';
const film = '#35326e';

/** What the reel looks like at one moment. */
export type Look = Pick<Round, 'radius' | 'gate'> & {
	/** The place at the gate, and whether the first picture comes after the last (wheel.svelte.ts). */
	at: number;
	endless: boolean;
	/** The film's pictures, how many of them have landed on the wheel, and their thumbnails, decoded, by ID. */
	frames: { id: string }[];
	landed: number;
	thumbs: Map<string, ImageBitmap>;
	/** The pictures that are held on screen for longer, by ID. */
	holds: Record<string, number>;
	/** The picture lifted off the wheel to go to another place, by the place it's at now. */
	lifted: number | undefined;
	/** Whether the film plays: the pictures away from the gate are then darker. */
	plays: boolean;
	/** How far the wheel has turned from the film, at 0, to the buttons, at 1, and the holes they're in. */
	over: number;
	sockets: number[];
	/** The ring: which hole it's around, counted from the gate, and how much of it shows, from 0 to 1. */
	ringAt: number;
	ring: number;
	/** The scale, how much of it shows, and how far along it its knob is, both from 0 to 1. */
	dial: Dial | undefined;
	lit: number;
	knob: number;
};

type Pen = CanvasRenderingContext2D;
type Spot = { x: number; y: number };

/** A spot at an angle, so far from the wheel's middle. */
export const spotAt = (angle: number, out: number): Spot => ({
	x: Math.cos(angle) * out,
	y: Math.sin(angle) * out
});

/** The angle of a button's hole: on the wheel's far side while the film is at the gate. */
export function socketAt(
	{ radius, gate, over }: Pick<Look, 'radius' | 'gate' | 'over'>,
	place: number
) {
	const { facing, way } = facingOf(gate);
	return facing + way * place * socketsOf(radius).step - (1 - over) * Math.PI;
}

function disc(pen: Pen, { x, y }: Spot, r: number) {
	pen.beginPath();
	pen.arc(x, y, r, 0, 2 * Math.PI);
}

function fillDisc(pen: Pen, spot: Spot, r: number, colour: string | CanvasGradient) {
	disc(pen, spot, r);
	pen.fillStyle = colour;
	pen.fill();
}

function ringDisc(pen: Pen, spot: Spot, r: number, colour: string, width: number) {
	disc(pen, spot, r);
	pen.lineWidth = width;
	pen.strokeStyle = colour;
	pen.stroke();
}

export function drawReel(canvas: HTMLCanvasElement, look: Look) {
	const { radius, gate, at, over, lit, lifted } = look;
	const { facing, way } = facingOf(gate);
	const { size: hole, ring, step } = holesOf(radius);
	const sockets = socketsOf(radius);
	const sharpness = Math.min(devicePixelRatio, 3);
	const outer = radius + edge;
	const size = Math.round(2 * outer * sharpness);
	if (canvas.width !== size) canvas.width = canvas.height = size;
	const pen = canvas.getContext('2d')!;
	pen.setTransform(size / 2 / outer, 0, 0, size / 2 / outer, size / 2, size / 2);
	pen.clearRect(-outer, -outer, 2 * outer, 2 * outer);
	/** How much of the film and of the buttons' holes shows: as the wheel turns, one gives way to the other. */
	const filmed = clamp(0, 1 - over * 1.5, 1);
	const holed = clamp(0, over * 1.5 - 0.5, 1);
	const centre = { x: 0, y: 0 };

	// The light on the wheel doesn't turn with it.
	const light = pen.createLinearGradient(-radius, -radius, radius, radius);
	light.addColorStop(0, '#6f66cf');
	light.addColorStop(0.5, '#443f8c');
	light.addColorStop(1, '#2a2760');
	pen.globalAlpha = 1;
	fillDisc(pen, centre, radius - 1, light);
	ringDisc(pen, centre, radius - 1, 'rgb(255 255 255 / 0.25)', 2);

	// Its teeth and rivets do, so it's seen to turn between the pictures too.
	const turned = facing - way * at * step + over * Math.PI;
	pen.globalAlpha = 1 - lit;
	for (let tooth = 0; tooth < holes * 4; tooth++)
		fillDisc(pen, spotAt(turned + (tooth * step) / 4, radius - 5), 1.6, 'rgb(20 19 44 / 0.55)');
	pen.globalAlpha = filmed;
	for (let rivet = 0; rivet < holes; rivet++) {
		const spot = spotAt(turned + (rivet + 0.5) * step, ring - hole * 0.62);
		fillDisc(pen, spot, 2.4, 'rgb(255 255 255 / 0.32)');
	}

	if (filmed) drawFilm(pen, look, filmed);
	pen.globalAlpha = holed;
	for (const place of look.sockets)
		if (holed)
			fillDisc(pen, spotAt(socketAt(look, place), sockets.ring), sockets.size / 2 + 2, empty);
	if (lit) drawScale(pen, look);

	// The ring stays at the gate, with a corner towards the picture, or goes around the button that's turned.
	const around = hole * 0.6 + 3;
	const wide = around + (sockets.size / 2 + 4 - around) * over;
	const middle = spotAt(
		facing + way * look.ringAt * sockets.step * over,
		ring + (sockets.ring - ring) * over
	);
	const carries = lifted !== undefined;
	if (!carries) {
		pen.globalAlpha = look.ring;
		ringDisc(pen, middle, wide, sun, 4);
	}
	pen.globalAlpha = filmed;
	pen.save();
	pen.translate(middle.x, middle.y);
	pen.rotate(facing);
	pen.beginPath();
	pen.moveTo(wide + 10, 0);
	pen.lineTo(wide, -8);
	pen.lineTo(wide, 8);
	pen.closePath();
	pen.fillStyle = carries ? sky : sun;
	pen.fill();
	pen.restore();
	if (carries && filmed) drawLifted(pen, look, middle, wide, sharpness);

	// The middle, under the big button.
	const inner = Math.min(ring - hole / 2 - 14, sockets.ring - sockets.size / 2 - 6);
	pen.globalAlpha = 1;
	fillDisc(pen, centre, inner, dark);
	ringDisc(pen, centre, inner, 'rgb(0 0 0 / 0.35)', 2);
}

/** The film's pictures in the wheel's holes, and after the last the camera's place. */
function drawFilm(pen: Pen, look: Look, alpha: number) {
	const { radius, gate, at, endless, frames, landed, lifted, dial, lit, over } = look;
	const { facing, way } = facingOf(gate);
	const { size: hole, ring, step } = holesOf(radius);
	const count = frames.length;
	const carries = lifted !== undefined;
	const written = dial?.written ? lit * alpha : 0;
	/** How bright the pictures away from the gate are, so the one at the gate stands out. */
	const dim = look.plays ? 0.55 : 1 - 0.6 * lit;

	/** One hole, `off` places from the gate. */
	const drawHole = (index: number, off: number) => {
		const near = Math.max(0, 1 - Math.abs(off));
		const middle = spotAt(facing + way * off * step + over * Math.PI, ring);
		const r = (hole / 2) * (1 + (carries ? 0 : 0.2 * near));
		const frame = index >= 0 && index < landed ? frames[index] : undefined;
		pen.globalAlpha = alpha;
		fillDisc(pen, middle, r, frame ? film : empty);
		if (frame) drawPicture(pen, look, frame.id, middle, r, alpha * (dim + (1 - dim) * near));
		pen.globalAlpha = alpha;
		ringDisc(pen, middle, r, `rgb(255 255 255 / ${frame ? 0.75 : 0.14})`, 2);
		if (frame && look.holds[frame.id] && !(written && near > 0.5)) drawFrost(pen, middle, r);
		if (carries || endless || index !== landed) return;
		// The camera's place: a little red button, for the big one.
		fillDisc(pen, middle, r * 0.55, coral);
		ringDisc(pen, middle, r * 0.55, '#fff', 3);
	};

	for (let place = Math.floor(at - holes / 2); place <= at + holes / 2; place++) {
		// The others pass under a picture that's lifted, from one side of it to the other.
		const past = place + 0.5 - at;
		const aside = Math.abs(past) < 0.5 ? 2 * past : past + 0.5 * Math.sign(past);
		const off = carries ? aside : place - at;
		if (off <= -holes / 2 || off > holes / 2) continue;
		if (carries) drawHole(place < lifted ? place : place + 1, off);
		else drawHole(endless ? ((place % count) + count) % count : place, off);
	}

	if (!written || !dial) return;
	// The amount, over the picture it's about.
	const middle = spotAt(facing, ring);
	pen.globalAlpha = written;
	fillDisc(pen, middle, hole * 0.6, 'rgb(20 19 44 / 0.66)');
	pen.fillStyle = '#fff';
	pen.font = `700 ${Math.round(hole * 0.42)}px "Baloo 2", system-ui, sans-serif`;
	pen.textAlign = 'center';
	pen.textBaseline = 'middle';
	pen.fillText(dial.text, middle.x, middle.y + hole * 0.03, hole);
}

/** A picture's thumbnail, which fills its round hole. */
function drawPicture(
	pen: Pen,
	{ thumbs }: Look,
	id: string,
	middle: Spot,
	r: number,
	alpha: number
) {
	const thumb = thumbs.get(id);
	if (!thumb) return;
	const cover = (2 * r) / Math.min(thumb.width, thumb.height);
	const width = thumb.width * cover;
	const height = thumb.height * cover;
	// Toys stand low in an upright picture, so the hole shows its lower part.
	const low = height > width ? (height - 2 * r) * 0.22 : 0;
	pen.save();
	disc(pen, middle, r);
	pen.clip();
	pen.globalAlpha = alpha;
	pen.drawImage(thumb, middle.x - width / 2, middle.y - height / 2 - low, width, height);
	pen.restore();
}

let flake: Path2D | undefined;

/** The snowflake on a picture that's held on screen for longer. */
function drawFrost(pen: Pen, middle: Spot, r: number) {
	flake ??= new Path2D('M2 12h20M12 2v20M20 16l-4-4 4-4M4 8l4 4-4 4M16 4l-4 4-4-4M8 20l4-4 4 4');
	const spot = { x: middle.x + r * 0.66, y: middle.y + r * 0.66 };
	fillDisc(pen, spot, 9, night);
	pen.save();
	pen.translate(spot.x - 6, spot.y - 6);
	pen.scale(0.5, 0.5);
	pen.lineWidth = 2.6;
	pen.lineCap = 'round';
	pen.strokeStyle = sky;
	pen.stroke(flake);
	pen.restore();
}

/** The picture that goes to another place in the film, lifted off the wheel. */
function drawLifted(pen: Pen, look: Look, middle: Spot, r: number, sharpness: number) {
	const frame = look.frames[look.lifted!];
	if (!frame) return;
	pen.save();
	pen.shadowColor = 'rgb(0 0 0 / 0.7)';
	pen.shadowBlur = 16 * sharpness;
	pen.shadowOffsetY = 6 * sharpness;
	fillDisc(pen, middle, r, film);
	pen.restore();
	drawPicture(pen, look, frame.id, middle, r, 1);
	ringDisc(pen, middle, r, sky, 5);
}

/** The scale along the rim, a slider bent around the wheel. */
function drawScale(pen: Pen, { radius, gate, dial, lit, knob }: Look) {
	if (!dial) return;
	const from = facingOf(gate).facing - reach;
	const r = radius - rim;
	const colour = dial.records ? coral : sun;
	const angle = from + 2 * reach * knob;
	const arc = (to: number, colour: string) => {
		pen.beginPath();
		pen.arc(0, 0, r, from, to);
		pen.strokeStyle = colour;
		pen.stroke();
	};
	pen.globalAlpha = lit;
	pen.lineCap = 'round';
	pen.lineWidth = 8;
	arc(from + 2 * reach, dark);
	// A mark for each step, unless there are too many to tell apart.
	for (let mark = 0; mark <= dial.most && dial.most <= 30; mark++) {
		const spot = spotAt(from + (2 * reach * mark) / dial.most, r);
		fillDisc(pen, spot, 1.3, 'rgb(255 255 255 / 0.4)');
	}
	arc(angle, colour);
	fillDisc(pen, spotAt(angle, r), 9, '#fff');
	pen.lineWidth = 3.5;
	pen.stroke();
}
