// Browser replacement for src/engine/host.ts (error class & constants only).
export const ENGINE_TIMEOUT = -32002;
export const ENGINE_MEMORY_LIMIT = -32003;

export class EngineError extends Error {
	readonly code: number;
	readonly data?: unknown;

	constructor(code: number, message: string, data?: unknown) {
		super(message);
		this.name = "EngineError";
		this.code = code;
		this.data = data;
	}
}
