// In-memory read-only VFS + POSIX path/url/module shims for browser-bundled src/ modules.
const decoder = new TextDecoder("utf-8");

const files = new Map<string, Uint8Array>();
const dirs = new Set<string>(["/"]);

function normalizePath(p: string): string {
	const raw = p.replace(/\\/g, "/");
	const abs = raw.startsWith("/");
	const parts: string[] = [];
	for (const seg of raw.split("/")) {
		if (!seg || seg === ".") continue;
		if (seg === "..") {
			if (parts.length > 0) parts.pop();
		} else {
			parts.push(seg);
		}
	}
	return (abs ? "/" : "") + parts.join("/");
}

export function registerVfs(
	entries: ReadonlyArray<[string, Uint8Array]>,
): void {
	files.clear();
	dirs.clear();
	dirs.add("/");
	for (const [rawPath, bytes] of entries) {
		const p = normalizePath(rawPath);
		files.set(p, bytes);
		let idx = p.indexOf("/", 1);
		while (idx !== -1) {
			dirs.add(p.slice(0, idx));
			idx = p.indexOf("/", idx + 1);
		}
	}
}

export function registerVfsText(path: string, text: string): void {
	const p = normalizePath(path);
	files.set(p, new TextEncoder().encode(text));
	let idx = p.indexOf("/", 1);
	while (idx !== -1) {
		dirs.add(p.slice(0, idx));
		idx = p.indexOf("/", idx + 1);
	}
}

// node:fs subset
export function existsSync(p: string): boolean {
	const n = normalizePath(p);
	return files.has(n) || dirs.has(n);
}

export function readFileSync(
	p: string,
	encoding?: string | { encoding?: string },
): string | Uint8Array {
	const n = normalizePath(p);
	const bytes = files.get(n);
	if (!bytes) {
		const err = new Error(`ENOENT: no such file in VFS: ${n}`) as Error & {
			code?: string;
		};
		err.code = "ENOENT";
		throw err;
	}
	const enc = typeof encoding === "string" ? encoding : encoding?.encoding;
	if (enc) return decoder.decode(bytes);
	return bytes;
}

export function statSync(p: string): {
	isDirectory(): boolean;
	isFile(): boolean;
} {
	const n = normalizePath(p);
	if (dirs.has(n)) {
		return { isDirectory: () => true, isFile: () => false };
	}
	if (files.has(n)) {
		return { isDirectory: () => false, isFile: () => true };
	}
	const err = new Error(`ENOENT: no such path in VFS: ${n}`) as Error & {
		code?: string;
	};
	err.code = "ENOENT";
	throw err;
}

// node:path subset
export function join(...parts: string[]): string {
	return normalizePath(parts.filter(Boolean).join("/"));
}

export function resolve(...parts: string[]): string {
	let acc = "/";
	for (const part of parts) {
		if (!part) continue;
		const norm = part.replace(/\\/g, "/");
		acc = norm.startsWith("/") ? norm : `${acc}/${norm}`;
	}
	return normalizePath(acc);
}

export function dirname(p: string): string {
	const n = normalizePath(p);
	const idx = n.lastIndexOf("/");
	if (idx <= 0) return "/";
	return n.slice(0, idx);
}

export function basename(p: string): string {
	const n = normalizePath(p);
	const idx = n.lastIndexOf("/");
	return idx === -1 ? n : n.slice(idx + 1);
}

// node:url subset
export function fileURLToPath(url: string | URL): string {
	const s = typeof url === "string" ? url : url.href;
	try {
		return normalizePath(new URL(s).pathname);
	} catch {
		return normalizePath(s.replace(/^file:\/\//, ""));
	}
}

// node:module subset
export function createRequire(_url: string | URL) {
	return (_specifier: string) => {
		throw new Error("createRequire is not available in the browser worker");
	};
}

export default {
	existsSync,
	readFileSync,
	statSync,
	join,
	resolve,
	dirname,
	basename,
	fileURLToPath,
	createRequire,
};
