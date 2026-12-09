#!/usr/bin/env bash
# Linux counterpart of init.ps1: fetch pinned PoB2, build pinned LuaJIT and the lua-utf8 C module,
# lay out runtime/ (bin/luajit, bin/lua-utf8.so, bin/luajit.commit, pob2/). Then run smoke unless --no-smoke.
# Needs git, make, gcc (Ubuntu: build-essential). The result runs on a host with only glibc + libz.so.1.
# Only lua-utf8 is built: it is the one native module the engine loads (see BIN_FILES_WIN in
# scripts/stage-runtime.mjs); lcurl is shimmed in lua/vendor/headless.lua, lzip/socket are GUI/update-only.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
rt="${POE2GC_RUNTIME:-$root/runtime}"
cache="$root/.cache"
mkdir -p "$rt/bin" "$cache"

pin() { node -e 'const p=require(process.argv[1]);process.stdout.write(p[process.argv[2]][process.argv[3]])' "$root/pins.json" "$1" "$2"; }
POB2_REPO="$(pin pob2 repo)"; POB2_COMMIT="$(pin pob2 commit)"
LJ_REPO="$(pin luajit repo)"; LJ_COMMIT="$(pin luajit commit)"
# Same luautf8 commit PoB's SimpleGraphic builds lua-utf8.dll from (submodule libs/luautf8 = tag 0.1.7).
UTF8_REPO="https://github.com/starwing/luautf8.git"
UTF8_COMMIT="d65ebfa4a00d6e582970ab729013bb2a629e74c9"

sync_repo() { # url commit dir
	if [ ! -d "$3/.git" ]; then git clone --quiet --filter=blob:none "$1" "$3"; fi
	git -C "$3" fetch --quiet origin
	git -C "$3" -c advice.detachedHead=false checkout --quiet "$2"
}
sync_repo "$POB2_REPO" "$POB2_COMMIT" "$rt/pob2"
sync_repo "$LJ_REPO" "$LJ_COMMIT" "$cache/luajit"
sync_repo "$UTF8_REPO" "$UTF8_COMMIT" "$cache/luautf8"
# PoB2 ships Windows-only DLLs in runtime/ (init.ps1 copies them to bin/). On Linux they cannot load and a
# `?.dll` cpath entry would find runtime/lua-utf8.dll before any .so, so drop them from the working tree.
rm -f "$rt/pob2/runtime/"*.dll

stamp="$rt/bin/luajit.commit"
built="$(cat "$stamp" 2>/dev/null || true)"
lj="$cache/luajit/src"
if [ ! -x "$lj/luajit" ] || [ "$built" != "$LJ_COMMIT" ]; then
	# Default BUILDMODE=mixed: a self-contained luajit that exports the Lua C API (-Wl,-E) to C modules.
	make -C "$cache/luajit" clean >/dev/null
	make -C "$cache/luajit" -j"$(nproc)"
fi
gcc -O2 -fPIC -shared -I"$lj" "$cache/luautf8/lutf8lib.c" -o "$cache/lua-utf8.so"
nm -D --defined-only "$cache/lua-utf8.so" | grep -q ' T luaopen_utf8$' || { echo "lua-utf8.so lacks luaopen_utf8" >&2; exit 1; }

install -m 755 "$lj/luajit" "$rt/bin/luajit"
install -m 644 "$cache/lua-utf8.so" "$rt/bin/lua-utf8.so"
printf '%s\n' "$LJ_COMMIT" >"$stamp"

if [ "${1:-}" != "--no-smoke" ]; then
	cd "$root"
	[ -d node_modules ] || npm ci
	npm run smoke
fi
