// Browser replacement for src/engine/paths.ts matching MEMFS mount points.
export interface RuntimePaths {
	root: string;
	pob2: string;
	luajit: string;
	lua: string;
}

export function runtimePaths(): RuntimePaths {
	return {
		root: "/runtime",
		pob2: "/pob2",
		luajit: "",
		lua: "/app/lua",
	};
}
