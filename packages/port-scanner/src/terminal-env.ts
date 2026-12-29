import os from "node:os";
import { EXEC_TIMEOUT_MS, psCommand, runTolerant } from "./exec.ts";
import { pickEnvValue, readEnvValuesLinuxProcfs } from "./procfs.ts";

/**
 * Environment keys that carry the owning terminal's id, in priority order.
 * host-service PTYs set SUPERSET_TERMINAL_ID; the desktop's own PTY path sets
 * SUPERSET_PANE_ID with the same value it registers the session under.
 */
export const TERMINAL_ID_ENV_KEYS = [
	"SUPERSET_TERMINAL_ID",
	"SUPERSET_PANE_ID",
] as const;

/**
 * Read the owning terminal id from each process's environment.
 *
 * Every terminal's shell is spawned with SUPERSET_TERMINAL_ID, and every
 * descendant inherits it — including servers that agents such as Claude Code
 * or Codex start in the background with a new session (setsid) and that are
 * reparented to PID 1 once their wrapper shell exits. Walking the ppid tree
 * from the shell loses those; the environment does not.
 *
 * Every requested pid is present in the result. null means the process has no
 * such variable or its environment can't be read: another user's process, or
 * on macOS a process that overwrote its argv area to set a title (Node's
 * `process.title`, zsh), which `ps -E` then can't decode. Callers propagate
 * ids from ancestors to cover the latter.
 */
export async function readTerminalIdsFromEnv(
	pids: number[],
	signal?: AbortSignal,
): Promise<Map<number, string | null>> {
	const values = new Map<number, string | null>();
	if (pids.length === 0) return values;

	const platform = os.platform();
	// A failed snapshot is not evidence that every detached server exited.
	// Let the manager preserve its last successful result and retry the scan.
	let read: Map<number, string | null>;
	try {
		read =
			platform === "linux"
				? await readEnvValuesLinuxProcfs(pids, TERMINAL_ID_ENV_KEYS, signal)
				: platform === "darwin"
					? await readTerminalIdsDarwin(pids, signal)
					: new Map<number, string | null>();
	} catch {
		// execFile errors can carry stdout containing complete environments.
		// Never let those values reach the manager's error logger.
		signal?.throwIfAborted();
		throw new Error("Process environment inspection failed");
	}

	for (const pid of pids) values.set(pid, read.get(pid) ?? null);
	return values;
}

async function readTerminalIdsDarwin(
	pids: number[],
	signal?: AbortSignal,
): Promise<Map<number, string | null>> {
	// -E: append the environment to the command column
	// -ww: unlimited width so nothing is truncated
	// -o pid=,command=: no header
	const options = {
		maxBuffer: 64 * 1024 * 1024,
		timeout: EXEC_TIMEOUT_MS,
		signal,
	};
	const wanted = new Set(pids);
	const selection = psSelection(wanted);
	const commands = await runTolerant(
		psCommand(),
		["-ww", "-o", "pid=,command=", ...selection],
		options,
	);
	const output = await runTolerant(
		psCommand(),
		["-Eww", "-o", "pid=,command=", ...selection],
		options,
	);
	return parsePsEnvOutput(output, commands, wanted);
}

/**
 * The `ps` arguments that select `pids`: a single pid by itself, otherwise every
 * process, for the caller to filter. On macOS `ps -p` is slow for a list of two or
 * more. With 2,200 processes it took 1.4 to 5 s for 2 pids and for 150 alike,
 * against 0.01 s for one pid, 0.3 s for `-A` and 0.6 s for `-A` with environments.
 */
export function psSelection(pids: Set<number>): string[] {
	return pids.size === 1 ? ["-p", [...pids].join(",")] : ["-A"];
}

/** The pid and the rest of each `ps` line, for the wanted pids only. */
function* psLines(
	output: string,
	wanted?: Set<number>,
): Generator<[pid: number, rest: string]> {
	for (const line of output.split("\n")) {
		const pid = Number.parseInt(line, 10);
		if (Number.isNaN(pid) || (wanted && !wanted.has(pid))) continue;
		const rest = line.match(/^\s*\d+\s+(.*)$/)?.[1];
		if (rest !== undefined) yield [pid, rest];
	}
}

/**
 * Strip the separately observed argv before inspecting `ps -Eww`'s appended
 * environment. Arguments can mention terminal IDs without owning a terminal.
 * If the observed argv prefix does not match, fail closed for that PID. This is a best-effort
 * attribution hint, not a security boundary: ps does not escape environment values.
 * With `wanted`, lines of other pids are skipped before their environment is split.
 */
export function parsePsEnvOutput(
	output: string,
	commandOutput: string,
	wanted?: Set<number>,
): Map<number, string | null> {
	const commands = new Map(psLines(commandOutput, wanted));
	const values = new Map<number, string | null>();
	for (const [pid, rest] of psLines(output, wanted)) {
		const command = commands.get(pid);
		const environment =
			command && rest.startsWith(`${command} `)
				? rest.slice(command.length + 1)
				: "";
		values.set(
			pid,
			pickEnvValue(environment.split(/\s+/), TERMINAL_ID_ENV_KEYS),
		);
	}
	return values;
}
