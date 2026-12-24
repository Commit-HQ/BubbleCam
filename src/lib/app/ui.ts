// Class names shared by the cartoons' page and the dialogs. The studio's buttons are ToyButton.svelte's.

/** What the actions on a light page share. */
const action =
	'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 font-display text-lg font-semibold transition';

/** The main action on a light page: an ink pill. */
export const inkButton = `${action} bg-ink text-white shadow-lg shadow-ink/20 hover:-translate-y-0.5 motion-reduce:hover:translate-y-0`;

/** An action that deletes something for good. */
export const dangerButton = `${action} bg-red-700 text-white shadow-lg shadow-red-900/20 hover:bg-red-800`;

/** A quieter action beside it. */
export const softButton = `${action} bg-white/70 text-ink ring-1 ring-ink/10 hover:bg-white`;

/** A dialog in the middle of the screen, over the dimmed page. */
export const modal =
	'm-auto w-[calc(100%-2rem)] max-w-md rounded-4xl bg-white p-7 text-ink shadow-2xl shadow-indigo-950/30 backdrop:bg-ink/40';
