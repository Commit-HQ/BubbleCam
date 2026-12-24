import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fillScreen } from './fullscreen.ts';
import { lockRotation } from './rotation.ts';

// A stand-in for a browser's tab on an Android phone. It locks the screen only while the page is full screen, and
// lets the page go full screen once for each tap. The studio wants the full screen by itself too, so it and the
// lock both wait for the first tap.
let page: EventTarget;
let full: boolean;
let locked: string | undefined;
let refused: number;
let tapped: boolean;
const settled = () => new Promise((resolve) => setTimeout(resolve));

async function tap() {
	tapped = true;
	page.dispatchEvent(new Event('pointerup'));
	await settled();
	tapped = false;
}

function setFull(on: boolean) {
	full = on;
	if (!on) locked = undefined;
	page.dispatchEvent(new Event('fullscreenchange'));
}

beforeEach(() => {
	page = new EventTarget();
	full = tapped = false;
	locked = undefined;
	refused = 0;
	const listening = {
		addEventListener: page.addEventListener.bind(page),
		removeEventListener: page.removeEventListener.bind(page)
	};
	const top = {};
	vi.stubGlobal('window', Object.assign(top, { top }));
	for (const [name, listen] of Object.entries(listening)) vi.stubGlobal(name, listen);
	vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('coarse') }));
	vi.stubGlobal('navigator', {
		userAgent: 'Android',
		maxTouchPoints: 5,
		userActivation: {
			get isActive() {
				return tapped;
			}
		}
	});
	vi.stubGlobal('screen', {
		orientation: {
			async lock(as: string) {
				if (!full) throw new DOMException('Not full screen', 'SecurityError');
				locked = as;
			},
			unlock: () => (locked = undefined)
		}
	});
	vi.stubGlobal('document', {
		...listening,
		fullscreenEnabled: true,
		get fullscreenElement() {
			return full ? {} : null;
		},
		documentElement: {
			async requestFullscreen() {
				if (!tapped) {
					refused++;
					throw new TypeError('No tap');
				}
				tapped = false;
				setFull(true);
			}
		},
		exitFullscreen: async () => setFull(false)
	});
});
afterEach(() => vi.unstubAllGlobals());

it('locks the screen from the first tap on, and lets it go', async () => {
	const release = lockRotation('landscape');
	await settled();
	expect(locked).toBeUndefined();
	await tap();
	expect([full, locked]).toEqual([true, 'landscape']);
	release();
	await settled();
	expect([full, locked]).toEqual([false, undefined]);
});

it('locks it when the studio took the whole screen with the same tap', async () => {
	const shrink = fillScreen();
	const release = lockRotation('portrait');
	await settled();
	await tap();
	expect([full, locked, refused]).toEqual([true, 'portrait', 0]);
	release();
	shrink();
	await settled();
	expect([full, locked]).toEqual([false, undefined]);
});

it('takes the whole screen once, and leaves someone who left it alone', async () => {
	const shrink = fillScreen();
	await tap();
	expect(full).toBe(true);
	setFull(false);
	await tap();
	expect(full).toBe(false);
	shrink();
});
