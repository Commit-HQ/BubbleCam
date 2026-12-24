// Decoding a film's pictures, on the page or in a worker, and drawing them on the page.

import { getImage } from './films.ts';

/** A picture of a film, decoded for drawing, at its own size or `width` pixels wide, or null if it can't be read. */
export async function decode(frameId: string, width?: number) {
	try {
		const blob = await getImage(frameId);
		if (!blob) return null;
		return await (width
			? createImageBitmap(blob, { resizeWidth: width })
			: createImageBitmap(blob));
	} catch {
		return null;
	}
}

/** Draws a picture on a canvas of its own size. Resizing a canvas clears it, so it's done only for another size. */
export function draw(
	canvas: HTMLCanvasElement,
	picture: ImageBitmap | HTMLCanvasElement | OffscreenCanvas
) {
	if (canvas.width !== picture.width) canvas.width = picture.width;
	if (canvas.height !== picture.height) canvas.height = picture.height;
	canvas.getContext('2d')!.drawImage(picture, 0, 0);
}

/** Shows a picture of a film on a canvas, if it's still `wanted` there once it has been decoded. */
export async function show(
	canvas: HTMLCanvasElement | undefined,
	frameId: string,
	wanted: () => boolean
) {
	const picture = await decode(frameId);
	if (picture && canvas && wanted()) draw(canvas, picture);
	picture?.close();
}
