import { useEffect, useMemo, useRef } from "react";
import { useCloudWorkspaces } from "renderer/hooks/useCloudWorkspaces";
import { useMatchRoute } from "renderer/hooks/useMatchRoute";
import { useHotkey } from "renderer/hotkeys";
import { useCloudSidebarStore } from "renderer/routes/_authenticated/_dashboard/stores/cloudSidebarStore";
import { useDashboardSidebarState } from "renderer/routes/_authenticated/hooks/useDashboardSidebarState";
import { useHostWorkspaces } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { useRevealWorkspaceIntent } from "renderer/stores/reveal-workspace-intent";
import { useSidebarSectionsCollapseStore } from "renderer/stores/sidebar-sections-collapse";
import { useWorkspaceSidebarStore } from "renderer/stores/workspace-sidebar-state";
import { useDashboardSidebarProjectGroups } from "../../providers/DashboardSidebarProjectGroupsProvider";
import type {
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
} from "../../types";
import { planWorkspaceReveal } from "../../utils/planWorkspaceReveal";
import { showSidebarWorkspaceRow } from "../../utils/showSidebarWorkspaceRow";

const UNANSWERED_REQUEST_MS = 2_000;
const MAX_PLANS_PER_REQUEST = 6;

interface UseRevealWorkspaceInSidebarOptions {
	pinnedWorkspaces: readonly { id: string }[];
	sessionChildren: readonly DashboardSidebarProjectChild[];
	projects: readonly DashboardSidebarProject[];
	filteredProjects: readonly DashboardSidebarProject[];
	clearFilters: () => void;
}

export function useRevealWorkspaceInSidebar({
	pinnedWorkspaces,
	sessionChildren,
	projects,
	filteredProjects,
	clearFilters,
}: UseRevealWorkspaceInSidebarOptions) {
	const request = useRevealWorkspaceIntent((state) => state.request);
	const isPanelCollapsed = useWorkspaceSidebarStore((state) =>
		state.isCollapsed(),
	);
	const collapsedLanes = useSidebarSectionsCollapseStore(
		(state) => state.collapsed,
	);
	const { ensureWorkspaceInSidebar, expandProject, expandSection } =
		useDashboardSidebarState();
	const { groups: projectGroups, toggleGroupCollapsed } =
		useDashboardSidebarProjectGroups();
	const collapsedProjectGroupIds = useMemo(
		() =>
			new Set(
				projectGroups
					.filter((group) => group.isCollapsed)
					.map((group) => group.id),
			),
		[projectGroups],
	);
	const { workspaces: hostWorkspaces } = useHostWorkspaces();
	const { workspaces: cloudWorkspaces } = useCloudWorkspaces();
	const plansRef = useRef({ requestId: 0, count: 0 });
	const cancelScrollRef = useRef<(() => void) | null>(null);
	const matchRoute = useMatchRoute();
	const match = matchRoute({ to: "/workspace/$workspaceId", fuzzy: true });
	const activeWorkspaceId = match === false ? null : match.workspaceId;

	useHotkey(
		"SHOW_WORKSPACE_IN_SIDEBAR",
		() => {
			if (activeWorkspaceId) {
				useRevealWorkspaceIntent.getState().reveal(activeWorkspaceId);
			}
		},
		{ enabled: activeWorkspaceId !== null },
	);

	useEffect(() => () => cancelScrollRef.current?.(), []);

	// A step that changes nothing never runs the effect below again, and the
	// request would then act on some unrelated change much later.
	useEffect(() => {
		if (!request) return;
		const timer = setTimeout(
			() => useRevealWorkspaceIntent.getState().settle(request.requestId),
			UNANSWERED_REQUEST_MS,
		);
		return () => clearTimeout(timer);
	}, [request]);

	useEffect(() => {
		if (!request) return;
		const { requestId, workspaceId } = request;

		// The collapsed rail shows other rows than the open panel, so plan from
		// the render that follows the opening.
		if (isPanelCollapsed) {
			useWorkspaceSidebarStore.getState().toggleCollapsed();
			return;
		}

		const plans =
			plansRef.current.requestId === requestId ? plansRef.current.count + 1 : 1;
		plansRef.current = { requestId, count: plans };

		const steps = planWorkspaceReveal({
			workspaceId,
			shown: { pinnedWorkspaces, sessionChildren, projects: filteredProjects },
			unfiltered: { pinnedWorkspaces, sessionChildren, projects },
			collapsedLanes,
			collapsedProjectGroupIds,
		});
		const workspace = hostWorkspaces.find(({ id }) => id === workspaceId);
		const cloudWorkspace = cloudWorkspaces?.find(
			({ id }) => id === workspaceId,
		);
		const cannotPlace =
			!workspace &&
			!cloudWorkspace &&
			steps.some((step) => step.type === "placeInSidebar");

		if (steps.length === 0 || plans > MAX_PLANS_PER_REQUEST || cannotPlace) {
			useRevealWorkspaceIntent.getState().settle(requestId);
			cancelScrollRef.current?.();
			cancelScrollRef.current = showSidebarWorkspaceRow(workspaceId);
			return;
		}

		for (const step of steps) {
			switch (step.type) {
				case "placeInSidebar":
					if (cloudWorkspace) {
						useCloudSidebarStore
							.getState()
							.setInSidebar(
								cloudWorkspace.organizationId,
								cloudWorkspace.id,
								true,
							);
					}
					if (workspace) {
						ensureWorkspaceInSidebar(workspace.id, workspace.projectId);
					}
					break;
				case "clearFilters":
					clearFilters();
					break;
				case "expandLane": {
					const lanes = useSidebarSectionsCollapseStore.getState();
					if (lanes.collapsed[step.lane]) lanes.toggle(step.lane);
					break;
				}
				case "expandProjectGroup":
					toggleGroupCollapsed(step.groupId);
					break;
				case "expandProject":
					expandProject(step.projectId);
					break;
				case "expandSection":
					expandSection(step.sectionId);
					break;
			}
		}
	}, [
		request,
		isPanelCollapsed,
		pinnedWorkspaces,
		sessionChildren,
		projects,
		filteredProjects,
		collapsedLanes,
		collapsedProjectGroupIds,
		toggleGroupCollapsed,
		hostWorkspaces,
		cloudWorkspaces,
		clearFilters,
		ensureWorkspaceInSidebar,
		expandProject,
		expandSection,
	]);
}
