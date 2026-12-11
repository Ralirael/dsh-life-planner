"""Build-independent packaging for the already built DSH and ChatGPT bundles."""

import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


REPO = Path(__file__).resolve().parent.parent


def package_version(path):
    return json.loads(path.read_text(encoding="utf-8"))["version"]


def public_files(directory):
    for item in sorted(directory.rglob("*")):
        if any(part in {"node_modules", ".git", "local", "audit", "archive", "__pycache__"}
               for part in item.relative_to(directory).parts):
            continue
        if not item.is_symlink() and item.is_file():
            if item.suffix in {".db", ".sqlite", ".sqlite3", ".log", ".pem", ".zip"}:
                raise ValueError(f"Unexpected private or generated file: {item.relative_to(directory)}")
            yield item


def write_bundle(output, name, sources, validator):
    target = output / f"{name}.zip"
    if target.exists():
        raise FileExistsError(f"Keep the existing archive intact: {target.name}")
    files = {}
    for path in sources:
        source = REPO / path
        if not source.exists():
            raise FileNotFoundError(f"Missing release input: {path}")
        for file in public_files(source) if source.is_dir() else [source]:
            files[file.relative_to(REPO).as_posix()] = file
    validator(files)
    stream = target.open("xb")
    try:
        with stream, ZipFile(stream, "w", compression=ZIP_DEFLATED) as archive:
            for relative, file in files.items():
                archive.write(file, f"{name}/{relative}")
        with target.open("rb") as source, ZipFile(source) as archive:
            if archive.testzip() is not None:
                raise OSError(f"Archive verification failed: {target.name}")
        with target.open("rb") as source:
            digest = hashlib.file_digest(source, "sha256").hexdigest()
    except Exception:
        target.unlink(missing_ok=True)
        raise
    print(f"{target.name}  sha256 {digest}")


def validate_dsh(files):
    version = package_version(files["plugin/package.json"])
    if f"v{version}" not in files["plugin/client.js"].read_text(encoding="utf-8"):
        raise ValueError("Rebuild plugin/client.js with node plugin/build-client.mjs")


def validate_chatgpt(files):
    for name in ("server.mjs", "server.cjs", "planning.html", "study.html", "permissions.html", "planner/index.js", "planner/dependencies.mjs"):
        if f"chatgpt-plugin/dist/{name}" not in files:
            raise ValueError(f"Run the ChatGPT build first; missing {name}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=REPO.parent / "dist")
    parser.add_argument("--host", choices=("all", "dsh", "chatgpt"), default="all")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    if args.host in ("all", "dsh"):
        version = package_version(REPO / "plugin/package.json")
        write_bundle(args.output, f"dsh-life-planner-{version}", [
            "LICENSE", "README.md", "CHANGELOG.md", "SECURITY.md", "docs", "study-preset",
            "plugin/package.json", "plugin/pnpm-lock.yaml", "plugin/README.md", "plugin/cordis.patch.yml", "plugin/icon.svg",
            "plugin/index.js", "plugin/client.js", "plugin/build-client.mjs", "plugin/src", "plugin/assets",
            "plugin/locale", "plugin/templates", "plugin/test",
        ], validate_dsh)
    if args.host in ("all", "chatgpt"):
        version = package_version(REPO / "chatgpt-plugin/plugin.json")
        write_bundle(args.output, f"chatgpt-life-planner-{version}", [
            "LICENSE", ".agents/plugins/marketplace.json", "chatgpt-plugin/README.md", "chatgpt-plugin/plugin.json",
            "chatgpt-plugin/mcp.json", "chatgpt-plugin/dist", "chatgpt-plugin/skills",
        ], validate_chatgpt)


if __name__ == "__main__":
    main()
