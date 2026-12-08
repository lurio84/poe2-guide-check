# Setup: fetch pinned PoB2, build pinned LuaJIT (msvcbuild, dynamic), assemble runtime/, run smoke.
# Windows only for now. Needs git, Node >= 24.12 and VS Build Tools (vcvars64.bat).
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$pins = Get-Content "$root\pins.json" -Raw | ConvertFrom-Json
$rt = "$root\runtime"
$cache = "$root\.cache"
New-Item -ItemType Directory -Force "$rt\bin", $cache | Out-Null

function Sync-Repo($url, $commit, $dir) {
    if (-not (Test-Path "$dir\.git")) { git clone --filter=blob:none $url $dir; if (-not $?) { throw "clone $url" } }
    git -C $dir fetch --quiet origin; git -C $dir checkout --quiet $commit; if (-not $?) { throw "checkout $commit" }
}
Sync-Repo $pins.pob2.repo $pins.pob2.commit "$rt\pob2"
Sync-Repo $pins.luajit.repo $pins.luajit.commit "$cache\luajit"

$src = "$cache\luajit\src"
$stamp = "$rt\bin\luajit.commit"
$built = if (Test-Path $stamp) { (Get-Content $stamp -Raw).Trim() } else { "" }
if (-not (Test-Path "$src\luajit.exe") -or $built -ne $pins.luajit.commit) {
    Remove-Item "$src\luajit.exe" -ErrorAction SilentlyContinue
    $vcvars = Get-ChildItem "${env:ProgramFiles(x86)}\Microsoft Visual Studio", "$env:ProgramFiles\Microsoft Visual Studio" -Recurse -Filter vcvars64.bat -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $vcvars) { throw "vcvars64.bat not found: install VS Build Tools (C++), or use the koffi fallback" }
    # NoDefaultCurrentDirectoryInExePath stops cmd from running msvcbuild's own helpers from the cwd.
    $cmd = "@echo off`r`nset NoDefaultCurrentDirectoryInExePath=`r`ncall `"$($vcvars.FullName)`" >nul 2>nul`r`ncd /d `"$src`"`r`ncall msvcbuild.bat"
    Set-Content "$src\build-poe2gc.cmd" -Value $cmd -Encoding ascii
    cmd /c "$src\build-poe2gc.cmd"
    if ($LASTEXITCODE -ne 0) { throw "LuaJIT build failed" }
}
# luajit.exe runs against PoB2's own lua51.dll (dynamic build), so copy PoB2's DLLs after ours.
Copy-Item "$src\luajit.exe" "$rt\bin\" -Force
Copy-Item "$rt\pob2\runtime\*.dll" "$rt\bin\" -Force
Set-Content $stamp -Value $pins.luajit.commit -Encoding ascii

Push-Location $root
try {
    if (-not (Test-Path node_modules)) { npm ci }
    git config core.hooksPath .githooks
    npm run smoke
} finally { Pop-Location }
