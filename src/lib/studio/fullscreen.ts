// The whole screen for the studio, where a browser's bars can make way for it. On an Android phone they do so at
// the first tap, which on a phone lying on its side gives the picture a fifth of the height back. An installed
// app has no bars. An iPhone gives a website no way to do it, and an iPad lays a button of its own over the page,
// so both stay as they are. Browser-only.

import { isAppleTouch } from './rotation.ts';

/** Whether there are bars to hide, on a device that's held in the hand. */
const canFill = () =>
	document.fullscreenEnabled &&
	window === window.top &&
	matchMedia('(pointer: coarse)').matches &&
	!matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches &&
	!isAppleTouch();

/**
 * Takes the whole screen at the first tap, until the returned function is called. Someone who leaves it before
 * then isn't brought back.
 */
export function fillScreen(): () => void {
	if (!canFill()) return () => {};
	let filled = false;
	const tapped = () => {
		removeEventListener('pointerup', tapped);
		if (document.fullscreenElement) return;
		filled = true;
		// Without its bars gone, the studio is only smaller.
		void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
	};
	addEventListener('pointerup', tapped);
	return () => {
		removeEventListener('pointerup', tapped);
		if (filled && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
	};
}
