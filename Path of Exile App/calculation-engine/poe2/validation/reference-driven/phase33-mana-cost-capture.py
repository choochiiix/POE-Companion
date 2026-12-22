"""Explicit, isolated PoB2 capture runner for the Phase 3.2 investigation."""

import argparse
import ctypes
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import tempfile
import zipfile


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
PIN = json.loads((HERE.parent / "fixtures.json").read_text(encoding="utf-8"))["upstream"]
ARCHIVE = ROOT / "node_modules" / "pob2.zip"
ARCHIVE_ROOT = f"PathOfBuilding-PoE2-{PIN['commit']}/"


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def under_directory(path: Path, directory: Path, label: str) -> Path:
    resolved = path.resolve()
    if not resolved.is_relative_to(directory.resolve()):
        raise ValueError(f"{label} must stay within {directory}")
    return resolved


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()

    input_path = under_directory(args.input, HERE, "Input")
    output_path = under_directory(args.output, HERE, "Output")
    if sha256(ARCHIVE.read_bytes()) != PIN["archiveSha256"]:
        raise ValueError("Pinned PoB2 archive SHA-256 mismatch")

    input_bytes = input_path.read_text(encoding="utf-8").encode()
    inputs = json.loads(input_bytes)
    lua_script = (HERE / "phase33-mana-cost-reference.lua").read_text(encoding="utf-8")
    runner_bytes = Path(__file__).read_text(encoding="utf-8").encode()

    original_cwd = Path.cwd()
    with tempfile.TemporaryDirectory(prefix="pob2-phase32-", dir=HERE) as temporary:
        work = Path(temporary).resolve()
        with zipfile.ZipFile(ARCHIVE) as archive:
            for entry in archive.infolist():
                if not entry.filename.startswith(ARCHIVE_ROOT):
                    continue
                relative = entry.filename.removeprefix(ARCHIVE_ROOT)
                pure = PurePosixPath(relative)
                if pure.is_absolute() or ".." in pure.parts:
                    raise ValueError(f"Unsafe archive path: {entry.filename}")
                if entry.is_dir() or not (relative.startswith(("src/", "runtime/")) or relative == "manifest.xml"):
                    continue
                if pure.suffix.lower() not in (".lua", ".json", ".jsonc", ".xml", ".txt", ".dll"):
                    continue
                destination = (work / Path(*pure.parts)).resolve()
                if not destination.is_relative_to(work):
                    raise ValueError(f"Archive path escaped the temporary directory: {entry.filename}")
                destination.parent.mkdir(parents=True, exist_ok=True)
                destination.write_bytes(archive.read(entry))

        with os.add_dll_directory(str(work / "runtime")):
            lua = ctypes.CDLL(str(work / "runtime" / "lua51.dll"))
            lua.luaL_newstate.restype = ctypes.c_void_p
            lua.luaL_openlibs.argtypes = [ctypes.c_void_p]
            lua.luaL_loadstring.argtypes = [ctypes.c_void_p, ctypes.c_char_p]
            lua.lua_pcall.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.c_int]
            lua.lua_tolstring.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_void_p]
            lua.lua_tolstring.restype = ctypes.c_char_p
            lua.lua_close.argtypes = [ctypes.c_void_p]
            state = lua.luaL_newstate()
            try:
                os.chdir(work / "src")
                lua.luaL_openlibs(state)
                bootstrap = (
                    "REFERENCE_DIR = " + json.dumps(HERE.as_posix()) + "\n"
                    "REFERENCE_INPUT = " + json.dumps(input_path.as_posix()) + "\n"
                    + r'''
arg = {}
package.path = './?.lua;../runtime/lua/?.lua;../runtime/lua/?/init.lua;' .. package.path
package.cpath = '../runtime/?.dll;' .. package.cpath
jit = require('jit')
bit = require('bit')
local originalLoadfile = loadfile
function loadfile(path)
  local file, err = io.open(path, 'rb')
  if not file then return nil, err end
  local text = file:read('*a'); file:close()
  text = text:gsub('^#@[^\n]*', '')
  return loadstring(text, '@' .. path)
end
function dofile(path) local f,err=loadfile(path); assert(f,err); return f() end
io.read = function() error('Headless startup requested interactive input') end
dofile('_SimpleGraphic.def.lua')
local originalDofile = dofile
function dofile(path)
  local result = originalDofile(path)
  if path == '_SimpleGraphic.def.lua' then
    LaunchSubScript = function() error('Background scripts disabled in reference capture') end
    SpawnProcess = function() error('Process launch disabled in reference capture') end
    OpenURL = function() error('URL opening disabled in reference capture') end
  end
  return result
end
dofile('HeadlessWrapper.lua')
assert(build, 'PoB2 build failed to initialize')
'''
                )
                code = bootstrap + "\n" + lua_script + "\nreturn require('dkjson').encode(trialResult)"
                status = lua.luaL_loadstring(state, code.encode("utf-8"))
                if not status:
                    status = lua.lua_pcall(state, 0, 1, 0)
                value = lua.lua_tolstring(state, -1, None)
                if status:
                    raise RuntimeError(value.decode(errors="replace") if value else "PoB2 Lua capture failed")
                captured = json.loads(value)
            finally:
                os.chdir(original_cwd)
                lua.lua_close(state)
                import _ctypes
                _ctypes.FreeLibrary(lua._handle)

    fixture_rows = []
    for fixture in inputs["fixtures"]:
        canonical_build = json.dumps(fixture["companionBuild"], sort_keys=True, separators=(",", ":")).encode()
        fixture_rows.append({
            "id": fixture["id"],
            "referenceXmlSha256": sha256(fixture["referenceXml"].encode()),
            "companionBuildSha256": sha256(canonical_build),
            "context": fixture["context"],
            "reference": captured[fixture["id"]],
        })

    output = {
        "schemaVersion": 1,
        "kind": "poe2-phase32-reference-driven-candidate",
        "reference": PIN,
        "inputSha256": sha256(input_bytes),
        "captureScriptSha256": sha256(lua_script.encode()),
        "runnerSha256": sha256(runner_bytes),
        "fixtures": fixture_rows,
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")
    print(f"Captured {len(fixture_rows)} controlled fixtures using PoB2 {PIN['version']}.")
    print(f"Candidate: {output_path}")


if __name__ == "__main__":
    main()

