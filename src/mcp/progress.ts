/**
 * R-12-progress (spec/R-12.md): `notifications/progress` while a comparison runs, so that a client with a
 * time limit on requests knows the server is alive. The engine gives no count of what is left, so there is
 * no `total`, and no `message`.
 */
import type { ServerContext } from "@modelcontextprotocol/server";

export const PROGRESS_EVERY_MS = 5_000;

/** Runs `work`; when the request came with a `progressToken`, reports to it until `work` ends or is cancelled. */
export async function withProgress<T>(
	ctx: ServerContext,
	work: () => Promise<T>,
): Promise<T> {
	const progressToken = ctx.mcpReq._meta?.progressToken;
	if (progressToken === undefined) return work();
	const { signal } = ctx.mcpReq;
	let progress = 0;
	const send = () => {
		if (signal.aborted) return;
		progress += 1;
		ctx.mcpReq
			.notify({
				method: "notifications/progress",
				params: { progressToken, progress },
			})
			.catch((err) => console.error("Failed to send progress:", err));
	};
	const timer = setInterval(send, PROGRESS_EVERY_MS);
	try {
		return await work();
	} finally {
		clearInterval(timer);
	}
}
