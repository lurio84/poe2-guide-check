import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, resolve } from "node:path";

const REL_TOL = 0.001; // 0.1%
const ABS_TOL = 1e-9;

const MIME = {
	".html": "text/html; charset=utf-8",
	".js": "application/javascript; charset=utf-8",
	".mjs": "application/javascript; charset=utf-8",
	".wasm": "application/wasm",
	".gz": "application/octet-stream",
	".json": "application/json; charset=utf-8",
};

export function numbersMatch(a, b) {
	if (a === b) return true;
	const diff = Math.abs(a - b);
	if (diff <= ABS_TOL) return true;
	const denom = Math.max(Math.abs(a), Math.abs(b));
	return denom > 0 && diff <= REL_TOL * denom;
}

function compareValues(nativeVal, wasmVal, path, diffs) {
	if (diffs.length >= 20) return;

	if (typeof nativeVal === "number" && typeof wasmVal === "number") {
		if (!numbersMatch(nativeVal, wasmVal)) {
			const rel =
				Math.max(Math.abs(nativeVal), Math.abs(wasmVal)) > 0
					? (
							(Math.abs(nativeVal - wasmVal) /
								Math.max(Math.abs(nativeVal), Math.abs(wasmVal))) *
							100
						).toFixed(4)
					: "inf";
			diffs.push(`${path}: native=${nativeVal} wasm=${wasmVal} (${rel}%)`);
		}
		return;
	}

	if (nativeVal === wasmVal) return;

	if (
		nativeVal === null ||
		wasmVal === null ||
		typeof nativeVal !== typeof wasmVal
	) {
		diffs.push(
			`${path}: native=${JSON.stringify(nativeVal)} wasm=${JSON.stringify(wasmVal)}`,
		);
		return;
	}

	if (Array.isArray(nativeVal) || Array.isArray(wasmVal)) {
		if (!Array.isArray(nativeVal) || !Array.isArray(wasmVal)) {
			diffs.push(`${path}: array mismatch`);
			return;
		}
		if (nativeVal.length !== wasmVal.length) {
			diffs.push(
				`${path}.length: native=${nativeVal.length} wasm=${wasmVal.length}`,
			);
		}
		const n = Math.min(nativeVal.length, wasmVal.length);
		for (let i = 0; i < n; i++) {
			compareValues(nativeVal[i], wasmVal[i], `${path}[${i}]`, diffs);
		}
		return;
	}

	if (typeof nativeVal === "object") {
		const keys = new Set([...Object.keys(nativeVal), ...Object.keys(wasmVal)]);
		for (const key of keys) {
			compareValues(nativeVal[key], wasmVal[key], `${path}.${key}`, diffs);
		}
		return;
	}

	diffs.push(
		`${path}: native=${JSON.stringify(nativeVal)} wasm=${JSON.stringify(wasmVal)}`,
	);
}

export function compareReports(nativeReport, wasmReport) {
	const diffs = [];

	const nativeKeys = (nativeReport.rows ?? []).map((r) => r.key);
	const wasmKeys = (wasmReport.rows ?? []).map((r) => r.key);
	if (nativeKeys.length !== wasmKeys.length) {
		diffs.push(
			`rows.length: native=${nativeKeys.length} wasm=${wasmKeys.length}`,
		);
	} else {
		for (let i = 0; i < nativeKeys.length; i++) {
			if (nativeKeys[i] !== wasmKeys[i]) {
				diffs.push(
					`rows[${i}].key: native=${nativeKeys[i]} wasm=${wasmKeys[i]}`,
				);
			}
		}
	}

	const rowCount = Math.min(
		(nativeReport.rows ?? []).length,
		(wasmReport.rows ?? []).length,
	);
	for (let i = 0; i < rowCount; i++) {
		const nr = nativeReport.rows[i];
		const wr = wasmReport.rows[i];
		for (const field of ["category", "name", "zero", "ambiguous", "illegal"]) {
			if (nr[field] !== wr[field]) {
				diffs.push(
					`rows[${i}](${nr.key}).${field}: native=${JSON.stringify(nr[field])} wasm=${JSON.stringify(wr[field])}`,
				);
			}
		}
		if (
			JSON.stringify(nr.ambiguousKeys ?? null) !==
			JSON.stringify(wr.ambiguousKeys ?? null)
		) {
			diffs.push(
				`rows[${i}](${nr.key}).ambiguousKeys: native=${JSON.stringify(nr.ambiguousKeys)} wasm=${JSON.stringify(wr.ambiguousKeys)}`,
			);
		}
	}

	compareValues(nativeReport, wasmReport, "report", diffs);
	return diffs;
}

export function startStaticServer(rootDir) {
	return new Promise((resolveServer, rejectServer) => {
		const server = createServer((req, res) => {
			const urlPath = (req.url ?? "/").split("?")[0];
			const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
			const filePath = resolve(rootDir, rel);
			if (
				!filePath.startsWith(rootDir) ||
				!existsSync(filePath) ||
				!statSync(filePath).isFile()
			) {
				res.writeHead(404);
				res.end("Not found");
				return;
			}
			const body = readFileSync(filePath);
			res.writeHead(200, {
				"content-type":
					MIME[extname(filePath).toLowerCase()] ?? "application/octet-stream",
				"content-length": String(body.byteLength),
				"cache-control": "no-store",
			});
			res.end(body);
		});
		server.on("error", rejectServer);
		server.listen(0, "127.0.0.1", () => {
			const addr = server.address();
			if (!addr || typeof addr === "string") {
				rejectServer(new Error("Failed to bind static server"));
				return;
			}
			resolveServer({ server, url: `http://127.0.0.1:${addr.port}/` });
		});
	});
}
