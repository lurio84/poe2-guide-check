#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <zlib.h>
#include <emscripten.h>

#include "lua.h"
#include "lualib.h"
#include "lauxlib.h"

extern int luaopen_utf8(lua_State *L);

static lua_State *g_L = NULL;
static lua_State *g_co = NULL;

/*
 * Memory for Lua (R-38). Path of Building sets a collector pause of 400 %, so garbage piles up to
 * several times the data in use. Lua does a full collection when an allocation is refused, then asks
 * again: past the soft limit this refuses once. The limit alone never fails a run: the second request
 * is always passed on, and data that still fills 3/4 of the limit moves it up.
 */
#define SOFT_LIMIT ((size_t)500 << 20)
static size_t g_used = 0;
static size_t g_limit = SOFT_LIMIT;
static int g_asked_again = 0; /* the last request was refused, so Lua has just collected */

/* The browser gave no more memory. Path of Building catches errors, so the host is told: a run that got
   here must not end in a report. */
static void out_of_memory(void) { EM_ASM({ Module.outOfMemory = true; }); }

/* The C libraries (files, zlib) can't collect: for them the first refusal is the end. Linked in place of
   the plain functions with --wrap (browser/scripts/build.mjs). */
void *__real_malloc(size_t size);
void *__real_calloc(size_t count, size_t size);
void *__real_realloc(void *ptr, size_t size);
void *__wrap_malloc(size_t size) {
	void *block = __real_malloc(size);
	if (block == NULL && size > 0) out_of_memory();
	return block;
}
void *__wrap_calloc(size_t count, size_t size) {
	void *block = __real_calloc(count, size);
	if (block == NULL && count > 0 && size > 0) out_of_memory();
	return block;
}
void *__wrap_realloc(void *ptr, size_t size) {
	void *block = __real_realloc(ptr, size);
	if (block == NULL && size > 0) out_of_memory();
	return block;
}

static int refuse(void) {
	/* with the collector stopped Lua does not ask again, it fails */
	if (g_L == NULL || !lua_gc(g_L, LUA_GCISRUNNING, 0)) return 0;
	g_asked_again = 1;
	return 1;
}

static void *lua_memory(void *ud, void *ptr, size_t osize, size_t nsize) {
	(void)ud;
	size_t old = ptr ? osize : 0; /* for a new block osize is the kind of object */
	if (nsize == 0) {
		free(ptr);
		g_used -= old;
		return NULL;
	}
	int again = 0;
	if (nsize > old) {
		size_t wanted = g_used - old + nsize;
		again = g_asked_again;
		g_asked_again = 0;
		if (again) {
			if (wanted > g_limit / 4 * 3) g_limit = wanted / 3 * 4;
		} else if (wanted > g_limit && refuse()) {
			return NULL;
		}
	}
	void *block = __real_realloc(ptr, nsize);
	if (block == NULL && nsize <= old) {
		block = ptr; /* no room to move it to a smaller block; Lua relies on this never failing */
	} else if (block == NULL) {
		if (again || !refuse()) out_of_memory();
		return NULL;
	}
	g_used = g_used - old + nsize;
	return block;
}

static int at_panic(lua_State *L) {
	const char *msg = lua_tostring(L, -1);
	fprintf(stderr, "Lua panic: %s\n", msg ? msg : "(no message)");
	return 0;
}

static int l_stdout_write(lua_State *L) {
	size_t len = 0;
	const char *s = luaL_checklstring(L, 1, &len);
	EM_ASM({
		if (Module.onProtoStdout) {
			Module.onProtoStdout(UTF8ToString($0, $1));
		}
	}, s, (int)len);
	return 0;
}

static int l_now_ms(lua_State *L) {
	lua_pushnumber(L, emscripten_get_now());
	return 1;
}

static int l_measure_tick(lua_State *L) {
	(void)L;
	EM_ASM({
		if (Module.onMeasureTick) {
			Module.onMeasureTick();
		}
	});
	return 0;
}

#define ZLIB_CHUNK 65536

static int l_zlib_deflate(lua_State *L) {
	size_t len = 0;
	const char *data = luaL_checklstring(L, 1, &len);
	int is_gzip = lua_toboolean(L, 2);

	z_stream strm;
	memset(&strm, 0, sizeof(strm));
	strm.next_in = (Bytef *)data;
	strm.avail_in = (uInt)len;

	if (deflateInit2(&strm, 9, Z_DEFLATED, is_gzip ? 31 : 15, 8, Z_DEFAULT_STRATEGY) != Z_OK) {
		lua_pushnil(L);
		lua_pushliteral(L, "deflateInit failed");
		return 2;
	}

	luaL_Buffer b;
	luaL_buffinit(L, &b);

	for (;;) {
		char *out = luaL_prepbuffsize(&b, ZLIB_CHUNK);
		strm.next_out = (Bytef *)out;
		strm.avail_out = ZLIB_CHUNK;
		int ret = deflate(&strm, Z_FINISH);
		if (ret != Z_OK && ret != Z_STREAM_END) {
			const char *zmsg = strm.msg;
			deflateEnd(&strm);
			lua_pushnil(L);
			if (zmsg) {
				lua_pushfstring(L, "zlib error %d: %s", ret, zmsg);
			} else {
				lua_pushfstring(L, "zlib error %d", ret);
			}
			return 2;
		}
		luaL_addsize(&b, ZLIB_CHUNK - strm.avail_out);
		if (ret == Z_STREAM_END) {
			break;
		}
	}

	deflateEnd(&strm);
	luaL_pushresult(&b);
	return 1;
}

static int l_zlib_inflate(lua_State *L) {
	size_t len = 0;
	const char *data = luaL_checklstring(L, 1, &len);

	z_stream strm;
	memset(&strm, 0, sizeof(strm));
	strm.next_in = (Bytef *)data;
	strm.avail_in = (uInt)len;

	if (inflateInit2(&strm, 47) != Z_OK) {
		lua_pushnil(L);
		lua_pushliteral(L, "inflateInit failed");
		return 2;
	}

	luaL_Buffer b;
	luaL_buffinit(L, &b);

	for (;;) {
		char *out = luaL_prepbuffsize(&b, ZLIB_CHUNK);
		strm.next_out = (Bytef *)out;
		strm.avail_out = ZLIB_CHUNK;
		int ret = inflate(&strm, Z_NO_FLUSH);
		if (ret != Z_OK && ret != Z_STREAM_END) {
			const char *zmsg = strm.msg;
			inflateEnd(&strm);
			lua_pushnil(L);
			if (zmsg) {
				lua_pushfstring(L, "zlib error %d: %s", ret, zmsg);
			} else {
				lua_pushfstring(L, "zlib error %d", ret);
			}
			return 2;
		}
		luaL_addsize(&b, ZLIB_CHUNK - strm.avail_out);
		if (ret == Z_STREAM_END) {
			break;
		}
	}

	uInt trailing = strm.avail_in;
	inflateEnd(&strm);
	if (trailing > 0) {
		lua_pushnil(L);
		lua_pushfstring(L, "trailing data after zlib stream (%d bytes)", (int)trailing);
		return 2;
	}

	luaL_pushresult(&b);
	return 1;
}

static int luaopen_poe2gc_zlib(lua_State *L) {
	static const luaL_Reg funcs[] = {
		{ "deflate", l_zlib_deflate },
		{ "inflate", l_zlib_inflate },
		{ NULL, NULL }
	};
	luaL_newlib(L, funcs);
	return 1;
}

static void register_preload(lua_State *L, const char *name, lua_CFunction fn) {
	lua_getglobal(L, "package");
	lua_getfield(L, -1, "preload");
	lua_pushcfunction(L, fn);
	lua_setfield(L, -2, name);
	lua_pop(L, 2);
}

static void report_co_error(lua_State *L, lua_State *co, const char *prefix) {
	const char *msg = lua_tostring(co, -1);
	luaL_traceback(L, co, msg ? msg : "(error object is not a string)", 1);
	fprintf(stderr, "%s: %s\n", prefix, lua_tostring(L, -1));
	lua_pop(L, 1);
}

EMSCRIPTEN_KEEPALIVE
int wasm_engine_init(
	const char *prelude_path,
	const char *bridge_path,
	const char *pob_root,
	const char *runtime_dir,
	const char *cwd
) {
	if (g_L != NULL) {
		lua_close(g_L);
		g_L = NULL;
		g_co = NULL;
	}

	if (chdir(cwd) != 0) {
		fprintf(stderr, "wasm_engine_init: chdir(%s) failed\n", cwd);
		return 1;
	}

	g_used = 0;
	g_limit = SOFT_LIMIT;
	g_asked_again = 0;
	g_L = lua_newstate(lua_memory, NULL);
	if (g_L == NULL) {
		fprintf(stderr, "wasm_engine_init: lua_newstate failed\n");
		return 1;
	}
	lua_atpanic(g_L, at_panic);
	luaL_openlibs(g_L);

	register_preload(g_L, "lua-utf8", luaopen_utf8);
	register_preload(g_L, "poe2gc_zlib", luaopen_poe2gc_zlib);

	lua_pushcfunction(g_L, l_stdout_write);
	lua_setglobal(g_L, "_wasm_stdout_write");

	lua_pushcfunction(g_L, l_now_ms);
	lua_setglobal(g_L, "_wasm_now_ms");

	lua_pushcfunction(g_L, l_measure_tick);
	lua_setglobal(g_L, "_wasm_measure_tick");

	/* Set arg table to match: luajit bridge.lua <pob2Root> <runtimeDir> */
	lua_newtable(g_L);
	lua_pushstring(g_L, bridge_path);
	lua_rawseti(g_L, -2, 0);
	lua_pushstring(g_L, pob_root);
	lua_rawseti(g_L, -2, 1);
	lua_pushstring(g_L, runtime_dir);
	lua_rawseti(g_L, -2, 2);
	lua_setglobal(g_L, "arg");

	if (luaL_dofile(g_L, prelude_path) != LUA_OK) {
		fprintf(stderr, "wasm_engine_init: prelude error: %s\n", lua_tostring(g_L, -1));
		lua_pop(g_L, 1);
		return 1;
	}

	g_co = lua_newthread(g_L);
	luaL_ref(g_L, LUA_REGISTRYINDEX); /* anchor coroutine against GC */

	if (luaL_loadfile(g_co, bridge_path) != LUA_OK) {
		fprintf(stderr, "wasm_engine_init: bridge load error: %s\n", lua_tostring(g_co, -1));
		return 1;
	}

	int status = lua_resume(g_co, NULL, 0);
	if (status == LUA_YIELD) {
		return 0;
	}
	if (status == LUA_OK) {
		return 2;
	}
	report_co_error(g_L, g_co, "wasm_engine_init: bridge startup error");
	return 1;
}

EMSCRIPTEN_KEEPALIVE
int wasm_engine_send_line(const char *line, int len) {
	if (g_co == NULL) {
		return -1;
	}
	lua_pushlstring(g_co, line, (size_t)len);
	int status = lua_resume(g_co, NULL, 1);
	if (status == LUA_YIELD) {
		return 0;
	}
	if (status == LUA_OK) {
		return 1;
	}
	report_co_error(g_L, g_co, "wasm_engine_send_line: bridge runtime error");
	return -1;
}

EMSCRIPTEN_KEEPALIVE
void wasm_engine_destroy(void) {
	if (g_L != NULL) {
		lua_close(g_L);
		g_L = NULL;
		g_co = NULL;
	}
}
