#!/usr/bin/env python3
"""Generate a compact, framework-friendly favicon set with ImageMagick."""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

CORE_FILENAMES = ("icon.png", "favicon.ico", "apple-icon.png")
ICO_SIZES = (16, 32, 48)


class FaviconError(RuntimeError):
    """Raised when generation or verification cannot safely finish."""


def image_magick_command() -> list[str]:
    magick = shutil.which("magick")
    if magick:
        return [magick]

    convert = shutil.which("convert")
    identify = shutil.which("identify")
    if convert and identify:
        return [convert]

    raise FaviconError(
        "ImageMagick is required. Install `magick` (ImageMagick 7) or the legacy "
        "`convert` and `identify` commands."
    )


def run(command: list[str]) -> str:
    completed = subprocess.run(command, check=False, capture_output=True, text=True)
    if completed.returncode != 0:
        detail = completed.stderr.strip() or completed.stdout.strip() or "unknown error"
        raise FaviconError(f"Command failed ({completed.returncode}): {detail}")
    return completed.stdout


def identify_prefix(command: list[str]) -> list[str]:
    if Path(command[0]).name == "magick":
        return [command[0], "identify"]
    identify = shutil.which("identify")
    if not identify:
        raise FaviconError("ImageMagick `identify` is required for output verification.")
    return [identify]


def identify(command: list[str], image: Path, template: str) -> str:
    return run([*identify_prefix(command), "-format", template, str(image)])


def validate_color(value: str) -> str:
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", value):
        raise argparse.ArgumentTypeError("use a six-digit hex color such as #FADBC9")
    return value.upper()


def verify_outputs(command: list[str], output_dir: Path) -> None:
    icon = output_dir / "icon.png"
    apple = output_dir / "apple-icon.png"
    favicon = output_dir / "favicon.ico"

    if identify(command, icon, "%wx%h").strip() != "512x512":
        raise FaviconError("icon.png is not 512x512")
    if identify(command, apple, "%wx%h").strip() != "180x180":
        raise FaviconError("apple-icon.png is not 180x180")

    apple_opaque = identify(command, apple, "%[opaque]").strip().lower()
    if apple_opaque != "true":
        raise FaviconError("apple-icon.png still contains transparent pixels")

    ico_dimensions = {
        line.strip()
        for line in identify(command, favicon, "%wx%h\n").splitlines()
        if line.strip()
    }
    expected_dimensions = {f"{size}x{size}" for size in ICO_SIZES}
    if ico_dimensions != expected_dimensions:
        raise FaviconError(
            f"favicon.ico frames are {sorted(ico_dimensions)}, expected {sorted(expected_dimensions)}"
        )

    empty = [name for name in CORE_FILENAMES if (output_dir / name).stat().st_size == 0]
    if empty:
        raise FaviconError(f"empty output files: {', '.join(empty)}")


def generate(source: Path, output_dir: Path, background: str, padding: int, force: bool) -> None:
    if not source.is_file():
        raise FaviconError(f"source file does not exist: {source}")
    if not 0 <= padding <= 128:
        raise FaviconError("padding must be between 0 and 128 pixels")

    output_dir.mkdir(parents=True, exist_ok=True)
    existing = [name for name in CORE_FILENAMES if (output_dir / name).exists()]
    if existing and not force:
        raise FaviconError(
            "refusing to replace existing files without --force: " + ", ".join(existing)
        )

    command = image_magick_command()
    content_size = 512 - (padding * 2)

    with tempfile.TemporaryDirectory(prefix=".favicon-", dir=output_dir) as temporary:
        temporary_dir = Path(temporary)
        normalized = temporary_dir / "icon.png"
        favicon = temporary_dir / "favicon.ico"
        apple = temporary_dir / "apple-icon.png"

        run(
            [
                *command,
                str(source),
                "-auto-orient",
                "-background",
                "none",
                "-alpha",
                "on",
                "-trim",
                "+repage",
                "-resize",
                f"{content_size}x{content_size}",
                "-gravity",
                "center",
                "-extent",
                "512x512",
                "-strip",
                f"PNG32:{normalized}",
            ]
        )
        run(
            [
                *command,
                str(normalized),
                "-define",
                "icon:auto-resize=16,32,48",
                str(favicon),
            ]
        )
        run(
            [
                *command,
                str(normalized),
                "-resize",
                "180x180",
                "-background",
                background,
                "-alpha",
                "remove",
                "-alpha",
                "off",
                "-strip",
                f"PNG24:{apple}",
            ]
        )

        verify_outputs(command, temporary_dir)
        for filename in CORE_FILENAMES:
            os.replace(temporary_dir / filename, output_dir / filename)

    verify_outputs(command, output_dir)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", required=True, type=Path, help="approved PNG, SVG, or raster source")
    parser.add_argument("--output-dir", required=True, type=Path, help="directory that receives the icon set")
    parser.add_argument(
        "--apple-background",
        default="#FFFFFF",
        type=validate_color,
        help="opaque Apple touch icon background (default: #FFFFFF)",
    )
    parser.add_argument(
        "--padding",
        default=24,
        type=int,
        help="transparent padding around the trimmed source on the 512px canvas (default: 24)",
    )
    parser.add_argument("--force", action="store_true", help="replace an existing generated set")
    return parser.parse_args()


def main() -> int:
    arguments = parse_args()
    try:
        generate(
            source=arguments.source.expanduser().resolve(),
            output_dir=arguments.output_dir.expanduser().resolve(),
            background=arguments.apple_background,
            padding=arguments.padding,
            force=arguments.force,
        )
    except FaviconError as error:
        print(f"error: {error}", file=sys.stderr)
        return 1

    print(f"generated and verified favicon set in {arguments.output_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
