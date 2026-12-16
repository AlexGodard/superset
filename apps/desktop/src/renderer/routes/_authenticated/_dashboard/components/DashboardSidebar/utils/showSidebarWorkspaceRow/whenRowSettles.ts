export interface FrameClock {
	requestFrame: (callback: () => void) => number;
	cancelFrame: (handle: number) => void;
	now: () => number;
}

const browserClock: FrameClock = {
	requestFrame: (callback) => requestAnimationFrame(callback),
	cancelFrame: (handle) => cancelAnimationFrame(handle),
	now: () => performance.now(),
};

const STILL_FRAMES = 3;

/**
 * A scroll aimed at a row whose surroundings still animate lands off target.
 * A row that never appears is dropped at the timeout; one still moving then
 * is taken as it is.
 */
export function whenRowSettles({
	readPlacement,
	onSettled,
	timeoutMs = 1500,
	clock = browserClock,
}: {
	/** Everything the scroll depends on, or null while the row is not on screen. */
	readPlacement: () => string | null;
	onSettled: () => void;
	timeoutMs?: number;
	clock?: FrameClock;
}): () => void {
	const startedAt = clock.now();
	let lastPlacement: string | null = null;
	let stillFrames = 0;
	let frame = 0;

	const tick = () => {
		const placement = readPlacement();
		const timedOut = clock.now() - startedAt >= timeoutMs;
		if (placement !== null) {
			stillFrames = placement === lastPlacement ? stillFrames + 1 : 0;
			lastPlacement = placement;
			if (stillFrames >= STILL_FRAMES || timedOut) {
				onSettled();
				return;
			}
		} else if (timedOut) {
			return;
		}
		frame = clock.requestFrame(tick);
	};
	frame = clock.requestFrame(tick);
	return () => clock.cancelFrame(frame);
}
