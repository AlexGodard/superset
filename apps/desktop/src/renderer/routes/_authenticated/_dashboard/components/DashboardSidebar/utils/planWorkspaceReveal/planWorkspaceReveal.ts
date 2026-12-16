import type {
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
} from "../../types";

export type WorkspaceRevealLane = "pinned" | "sessions" | "workspaces";

export type WorkspaceRevealStep =
	| { type: "placeInSidebar" }
	| { type: "clearFilters" }
	| { type: "expandLane"; lane: WorkspaceRevealLane }
	| { type: "expandProjectGroup"; groupId: string }
	| { type: "expandProject"; projectId: string }
	| { type: "expandSection"; sectionId: string };

interface SidebarRows {
	pinnedWorkspaces: readonly { id: string }[];
	sessionChildren: readonly DashboardSidebarProjectChild[];
	projects: readonly DashboardSidebarProject[];
}

interface RowLocation {
	/** Null for a project in a group: the group collapses on its own, not with the Workspaces lane. */
	lane: WorkspaceRevealLane | null;
	groupId: string | null;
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
			groupId: null,
			collapsedProjectId: null,
			collapsedSectionId: null,
		};
	}
	const session = findInChildren(rows.sessionChildren, workspaceId);
	if (session) {
		return {
			lane: "sessions",
			groupId: null,
			collapsedProjectId: null,
			...session,
		};
	}
	for (const project of rows.projects) {
		const found = findInChildren(project.children, workspaceId);
		if (found) {
			return {
				lane: project.groupId === null ? "workspaces" : null,
				groupId: project.groupId,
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
	collapsedProjectGroupIds,
}: {
	workspaceId: string;
	shown: SidebarRows;
	unfiltered: SidebarRows;
	collapsedLanes: Record<WorkspaceRevealLane, boolean>;
	collapsedProjectGroupIds: ReadonlySet<string>;
}): WorkspaceRevealStep[] {
	const location = locate(shown, workspaceId);
	if (!location) {
		return locate(unfiltered, workspaceId)
			? [{ type: "clearFilters" }]
			: [{ type: "placeInSidebar" }];
	}

	const steps: WorkspaceRevealStep[] = [];
	if (location.lane !== null && collapsedLanes[location.lane]) {
		steps.push({ type: "expandLane", lane: location.lane });
	}
	if (
		location.groupId !== null &&
		collapsedProjectGroupIds.has(location.groupId)
	) {
		steps.push({ type: "expandProjectGroup", groupId: location.groupId });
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
