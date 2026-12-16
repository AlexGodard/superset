import { describe, expect, test } from "bun:test";
import {
	makeProject,
	makeSection,
	makeWorkspace,
} from "../testProjectFixtures";
import { planWorkspaceReveal } from "./planWorkspaceReveal";

const target = makeWorkspace({ id: "target", name: "Target" });
const other = makeWorkspace({ id: "other", name: "Other" });
const allExpanded = { pinned: false, sessions: false, workspaces: false };

function sidebar(
	overrides: Partial<Parameters<typeof planWorkspaceReveal>[0]["shown"]> = {},
) {
	return {
		pinnedWorkspaces: [],
		sessionChildren: [],
		projects: [],
		...overrides,
	};
}

function projectHolding(
	workspace: typeof target,
	{ projectCollapsed = false, folderCollapsed = null as boolean | null } = {},
) {
	return makeProject({
		id: "project-1",
		name: "Project",
		isCollapsed: projectCollapsed,
		children:
			folderCollapsed === null
				? [{ type: "workspace", workspace }]
				: [
						{
							type: "section",
							section: makeSection({
								id: "folder-1",
								name: "Folder",
								isCollapsed: folderCollapsed,
								workspaces: [workspace],
							}),
						},
					],
	});
}

describe("planWorkspaceReveal", () => {
	test("a row already on show needs nothing", () => {
		const shown = sidebar({ projects: [projectHolding(target)] });

		expect(
			planWorkspaceReveal({
				workspaceId: "target",
				shown,
				unfiltered: shown,
				collapsedLanes: allExpanded,
			}),
		).toEqual([]);
	});

	test("a row in a collapsed folder of a collapsed project under a collapsed list expands all three", () => {
		const shown = sidebar({
			projects: [
				projectHolding(target, {
					projectCollapsed: true,
					folderCollapsed: true,
				}),
			],
		});

		expect(
			planWorkspaceReveal({
				workspaceId: "target",
				shown,
				unfiltered: shown,
				collapsedLanes: { ...allExpanded, workspaces: true },
			}),
		).toEqual([
			{ type: "expandLane", lane: "workspaces" },
			{ type: "expandProject", projectId: "project-1" },
			{ type: "expandSection", sectionId: "folder-1" },
		]);
	});

	test("a pinned row expands only the Pinned lane, whatever its project's state", () => {
		const shown = sidebar({
			pinnedWorkspaces: [target],
			projects: [projectHolding(other, { projectCollapsed: true })],
		});

		expect(
			planWorkspaceReveal({
				workspaceId: "target",
				shown,
				unfiltered: shown,
				collapsedLanes: { pinned: true, sessions: true, workspaces: true },
			}),
		).toEqual([{ type: "expandLane", lane: "pinned" }]);
	});

	test("a session in a collapsed folder expands the Sessions lane and the folder", () => {
		const shown = sidebar({
			sessionChildren: [
				{
					type: "section",
					section: makeSection({
						id: "session-folder",
						name: "Folder",
						isCollapsed: true,
						workspaces: [target],
					}),
				},
			],
		});

		expect(
			planWorkspaceReveal({
				workspaceId: "target",
				shown,
				unfiltered: shown,
				collapsedLanes: { ...allExpanded, sessions: true },
			}),
		).toEqual([
			{ type: "expandLane", lane: "sessions" },
			{ type: "expandSection", sectionId: "session-folder" },
		]);
	});

	test("a row the filters leave out clears the filters first", () => {
		expect(
			planWorkspaceReveal({
				workspaceId: "target",
				shown: sidebar({ projects: [projectHolding(other)] }),
				unfiltered: sidebar({
					projects: [projectHolding(target, { projectCollapsed: true })],
				}),
				collapsedLanes: allExpanded,
			}),
		).toEqual([{ type: "clearFilters" }]);
	});

	test("a workspace the sidebar does not hold is placed in it", () => {
		const shown = sidebar({ projects: [projectHolding(other)] });

		expect(
			planWorkspaceReveal({
				workspaceId: "target",
				shown,
				unfiltered: shown,
				collapsedLanes: allExpanded,
			}),
		).toEqual([{ type: "placeInSidebar" }]);
	});
});
