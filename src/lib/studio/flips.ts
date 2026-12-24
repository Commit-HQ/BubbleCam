// Small copies of a film's pictures, decoded ahead, so that turning the reel (src/lib/app/Reel.svelte) flips
// through them as fast as the finger goes. The picture the reel stops at is then shown at its own size.

import { decode } from './decode.ts';

/** How many copies are kept, those nearest to the picture at the reel's gate. The others flip as thumbnails. */
const most = 60;

export class Flips {
	#copies = new Map<string, ImageBitmap>();
	/** Counts the rounds of decoding, so one that's been overtaken by another stops. */
	#round = 0;

	/** The copy of a picture, once it's decoded. */
	get(frameId: string) {
		return this.#copies.get(frameId);
	}

	/** Has copies `width` pixels wide of the pictures nearest to the one at `middle`, and lets the others go. */
	async keep(frameIds: string[], middle: number, width: number) {
		const round = ++this.#round;
		const far = (index: number) => Math.abs(index - middle);
		const near = [...frameIds.keys()]
			.sort((one, other) => far(one) - far(other))
			.slice(0, most)
			.map((index) => frameIds[index]);
		for (const [id, copy] of this.#copies) {
			if (near.includes(id)) continue;
			copy.close();
			this.#copies.delete(id);
		}
		for (const id of near) {
			if (this.#copies.has(id)) continue;
			const copy = await decode(id, width);
			if (round !== this.#round) return copy?.close();
			if (copy) this.#copies.set(id, copy);
		}
	}

	close() {
		this.#round++;
		for (const copy of this.#copies.values()) copy.close();
		this.#copies.clear();
	}
}
