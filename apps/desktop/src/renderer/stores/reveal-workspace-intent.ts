import { create } from "zustand";

interface RevealWorkspaceRequest {
	workspaceId: string;
	requestId: number;
}

interface RevealWorkspaceIntentState {
	request: RevealWorkspaceRequest | null;
	reveal: (workspaceId: string) => void;
	settle: (requestId: number) => void;
}

let lastRequestId = 0;

export const useRevealWorkspaceIntent = create<RevealWorkspaceIntentState>(
	(set) => ({
		request: null,
		reveal: (workspaceId) => {
			lastRequestId += 1;
			set({ request: { workspaceId, requestId: lastRequestId } });
		},
		settle: (requestId) =>
			set((state) =>
				state.request?.requestId === requestId ? { request: null } : state,
			),
	}),
);
