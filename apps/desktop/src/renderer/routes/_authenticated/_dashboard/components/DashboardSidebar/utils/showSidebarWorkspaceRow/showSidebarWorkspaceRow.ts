import { whenRowSettles } from "./whenRowSettles";

export const SIDEBAR_WORKSPACE_ROW_ATTRIBUTE = "data-sidebar-workspace-id";

/** The list fades its top and bottom edges; a row under the fade counts as off screen. */
const EDGE_MARGIN_PX = 40;

function findRow(workspaceId: string): HTMLElement | null {
	return document.querySelector<HTMLElement>(
		`[${SIDEBAR_WORKSPACE_ROW_ATTRIBUTE}="${CSS.escape(workspaceId)}"]`,
	);
}

function findList(row: HTMLElement): HTMLElement | null {
	for (let parent = row.parentElement; parent; parent = parent.parentElement) {
		const { overflowY } = getComputedStyle(parent);
		if (overflowY === "auto" || overflowY === "scroll") return parent;
	}
	return null;
}

// The panel slides sideways, sections above the row grow and move it, and the
// row's own section grows under it and lengthens the list: all three must be
// over before the scroll is aimed.
function readPlacement(workspaceId: string): string | null {
	const row = findRow(workspaceId);
	if (!row?.checkVisibility({ visibilityProperty: true })) return null;
	const { top, left } = row.getBoundingClientRect();
	return `${top}:${left}:${findList(row)?.scrollHeight ?? 0}`;
}

// `scrollIntoView` also scrolls every clipped ancestor, which would shift the
// window's own layout.
function centerInList(row: HTMLElement, smooth: boolean) {
	const list = findList(row);
	if (!list) return;
	const rowRect = row.getBoundingClientRect();
	const listRect = list.getBoundingClientRect();
	const isOnShow =
		rowRect.top >= listRect.top + EDGE_MARGIN_PX &&
		rowRect.bottom <= listRect.bottom - EDGE_MARGIN_PX;
	if (isOnShow) return;
	list.scrollTo({
		top:
			list.scrollTop +
			(rowRect.top - listRect.top) -
			(list.clientHeight - rowRect.height) / 2,
		behavior: smooth ? "smooth" : "auto",
	});
}

export function showSidebarWorkspaceRow(workspaceId: string): () => void {
	return whenRowSettles({
		readPlacement: () => readPlacement(workspaceId),
		onSettled: () => {
			const row = findRow(workspaceId);
			if (!row) return;
			const reducedMotion = window.matchMedia(
				"(prefers-reduced-motion: reduce)",
			).matches;
			centerInList(row, !reducedMotion);
			if (!reducedMotion) {
				row.animate([{ opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }], {
					duration: 450,
					iterations: 2,
					easing: "ease-in-out",
				});
			}
		},
	});
}
