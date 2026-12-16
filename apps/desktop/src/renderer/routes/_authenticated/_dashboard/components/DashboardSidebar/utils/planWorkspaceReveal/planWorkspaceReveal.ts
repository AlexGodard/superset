import type {
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
} from "../../types";

export type WorkspaceRevealLane = "pinned" | "sessions" | "workspaces";

export type WorkspaceRevealStep =
	| { type: "placeInSidebar" }
	| { type: "clearFilters" }
	| { type: "expandLane"; lane: WorkspaceRevealLane }
	| { type: "expandProject"; projectId: string }
	| { type: "expandSection"; sectionId: string };

interface SidebarRows {
	pinnedWorkspaces: readonly { id: string }[];
	sessionChildren: readonly DashboardSidebarProjectChild[];
	projects: readonly DashboardSidebarProject[];
}

interface RowLocation {
	lane: WorkspaceRevealLane;
	collapsedProjectId: string | null;
	collapsedSectionId: string | null;
}

function findInChildren(
	children: readonly DashboardSidebarProjectChild[],
	workspaceId: string,
): { collapsedSectionId: string | null } | null {
	for (const child of children) {
		if (child.type === "workspace") {
			if (child.workspace.id === workspaceId) {
				return { collapsedSectionId: null };
			}
			continue;
		}
		if (child.section.workspaces.some(({ id }) => id === workspaceId)) {
			return {
				collapsedSectionId: child.section.isCollapsed ? child.section.id : null,
			};
		}
	}
	return null;
}

function locate(rows: SidebarRows, workspaceId: string): RowLocation | null {
	if (rows.pinnedWorkspaces.some(({ id }) => id === workspaceId)) {
		return {
			lane: "pinned",
			collapsedProjectId: null,
			collapsedSectionId: null,
		};
	}
	const session = findInChildren(rows.sessionChildren, workspaceId);
	if (session) {
		return { lane: "sessions", collapsedProjectId: null, ...session };
	}
	for (const project of rows.projects) {
		const found = findInChildren(project.children, workspaceId);
		if (found) {
			return {
				lane: "workspaces",
				collapsedProjectId: project.isCollapsed ? project.id : null,
				...found,
			};
		}
	}
	return null;
}

/** A cleared filter or a new placement changes where the row is: plan again after either. */
export function planWorkspaceReveal({
	workspaceId,
	shown,
	unfiltered,
	collapsedLanes,
}: {
	workspaceId: string;
	shown: SidebarRows;
	unfiltered: SidebarRows;
	collapsedLanes: Record<WorkspaceRevealLane, boolean>;
}): WorkspaceRevealStep[] {
	const location = locate(shown, workspaceId);
	if (!location) {
		return locate(unfiltered, workspaceId)
			? [{ type: "clearFilters" }]
			: [{ type: "placeInSidebar" }];
	}

	const steps: WorkspaceRevealStep[] = [];
	if (collapsedLanes[location.lane]) {
		steps.push({ type: "expandLane", lane: location.lane });
	}
	if (location.collapsedProjectId !== null) {
		steps.push({
			type: "expandProject",
			projectId: location.collapsedProjectId,
		});
	}
	if (location.collapsedSectionId !== null) {
		steps.push({
			type: "expandSection",
			sectionId: location.collapsedSectionId,
		});
	}
	return steps;
}
