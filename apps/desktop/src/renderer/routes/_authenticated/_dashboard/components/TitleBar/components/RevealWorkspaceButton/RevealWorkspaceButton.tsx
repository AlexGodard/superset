import { useLingui } from "@lingui/react/macro";
import {
	HEADER_ICON_BUTTON_CLASS,
	HEADER_ICON_STROKE_WIDTH,
} from "@superset/ui/lib/header-controls";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { LocateFixed } from "lucide-react";
import { useMatchRoute } from "renderer/hooks/useMatchRoute";
import { HotkeyLabel } from "renderer/hotkeys";
import { useRevealWorkspaceIntent } from "renderer/stores/reveal-workspace-intent";

export function RevealWorkspaceButton() {
	const { t } = useLingui();
	const matchRoute = useMatchRoute();
	const match = matchRoute({ to: "/workspace/$workspaceId", fuzzy: true });
	if (match === false) return null;
	const { workspaceId } = match;
	const label = t({ message: "Show Workspace in Sidebar" });

	return (
		<Tooltip delayDuration={300}>
			<TooltipTrigger asChild>
				<button
					type="button"
					aria-label={label}
					onClick={() =>
						useRevealWorkspaceIntent.getState().reveal(workspaceId)
					}
					className={cn("no-drag", HEADER_ICON_BUTTON_CLASS)}
				>
					<LocateFixed
						className="size-4"
						strokeWidth={HEADER_ICON_STROKE_WIDTH}
					/>
				</button>
			</TooltipTrigger>
			<TooltipContent side="bottom">
				<HotkeyLabel label={label} id="SHOW_WORKSPACE_IN_SIDEBAR" />
			</TooltipContent>
		</Tooltip>
	);
}
