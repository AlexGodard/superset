import { describe, expect, test } from "bun:test";
import { useRevealWorkspaceIntent } from "./reveal-workspace-intent";

describe("useRevealWorkspaceIntent", () => {
	test("a request made after the last one settled gets a new id", () => {
		const { reveal, settle } = useRevealWorkspaceIntent.getState();
		const ids: number[] = [];

		for (let i = 0; i < 3; i += 1) {
			reveal("workspace-1");
			const request = useRevealWorkspaceIntent.getState().request;
			if (!request) throw new Error("no request");
			ids.push(request.requestId);
			settle(request.requestId);
		}

		expect(new Set(ids).size).toBe(3);
		expect(useRevealWorkspaceIntent.getState().request).toBeNull();
	});

	test("settling a replaced request leaves the new one", () => {
		const { reveal, settle } = useRevealWorkspaceIntent.getState();
		reveal("workspace-1");
		const first = useRevealWorkspaceIntent.getState().request;
		reveal("workspace-2");

		settle(first?.requestId ?? -1);

		expect(useRevealWorkspaceIntent.getState().request?.workspaceId).toBe(
			"workspace-2",
		);
	});
});
