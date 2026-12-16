import { describe, expect, test } from "bun:test";
import { type FrameClock, whenRowSettles } from "./whenRowSettles";

function frameByFrame(placements: Array<string | null>) {
	let time = 0;
	let pending: (() => void) | null = null;
	let frame = 0;
	const clock: FrameClock = {
		requestFrame: (callback) => {
			pending = callback;
			return 1;
		},
		cancelFrame: () => {
			pending = null;
		},
		now: () => time,
	};
	const readPlacement = () =>
		placements[Math.min(frame, placements.length - 1)] ?? null;
	const runFrames = (count: number) => {
		for (let i = 0; i < count && pending; i += 1) {
			const callback = pending;
			pending = null;
			time += 16;
			callback();
			frame += 1;
		}
		return frame;
	};
	return {
		clock,
		readPlacement,
		runFrames,
		framesRun: () => frame,
		isWaiting: () => pending !== null,
	};
}

describe("whenRowSettles", () => {
	test("waits for the row to appear and stop moving", () => {
		const frames = frameByFrame([
			null,
			null,
			"40",
			"80",
			"120",
			"120",
			"120",
			"120",
		]);
		const settledAfterFrames: number[] = [];

		whenRowSettles({
			readPlacement: frames.readPlacement,
			onSettled: () => {
				settledAfterFrames.push(frames.framesRun());
			},
			clock: frames.clock,
		});
		frames.runFrames(20);

		expect(settledAfterFrames).toEqual([7]);
		expect(frames.isWaiting()).toBeFalse();
	});

	test("takes a row that is still moving at the timeout as it is", () => {
		let top = 0;
		const frames = frameByFrame([]);
		let settled = false;

		whenRowSettles({
			readPlacement: () => {
				top += 1;
				return String(top);
			},
			onSettled: () => {
				settled = true;
			},
			timeoutMs: 160,
			clock: frames.clock,
		});

		expect(frames.runFrames(100)).toBe(10);
		expect(settled).toBeTrue();
	});

	test("drops a row that never appears", () => {
		const frames = frameByFrame([null]);
		let settled = false;

		whenRowSettles({
			readPlacement: frames.readPlacement,
			onSettled: () => {
				settled = true;
			},
			timeoutMs: 160,
			clock: frames.clock,
		});

		expect(frames.runFrames(100)).toBe(10);
		expect(settled).toBeFalse();
		expect(frames.isWaiting()).toBeFalse();
	});

	test("stops when cancelled", () => {
		const frames = frameByFrame(["120"]);
		let settled = false;

		const cancel = whenRowSettles({
			readPlacement: frames.readPlacement,
			onSettled: () => {
				settled = true;
			},
			clock: frames.clock,
		});
		frames.runFrames(1);
		cancel();

		expect(frames.runFrames(20)).toBe(1);
		expect(settled).toBeFalse();
	});
});
