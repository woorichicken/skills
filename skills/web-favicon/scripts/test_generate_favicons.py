#!/usr/bin/env python3
"""Behavior tests for generate_favicons.py."""

from __future__ import annotations

import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("generate_favicons.py")


def magick_command() -> list[str] | None:
    executable = shutil.which("magick")
    if executable:
        return [executable]
    executable = shutil.which("convert")
    return [executable] if executable else None


@unittest.skipUnless(magick_command(), "ImageMagick is not installed")
class GenerateFaviconsTest(unittest.TestCase):
    def test_generates_verified_set_and_requires_force_to_replace_it(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / "source.png"
            output = root / "icons"
            subprocess.run(
                [
                    *magick_command(),  # type: ignore[arg-type]
                    "-size",
                    "256x160",
                    "xc:none",
                    "-fill",
                    "#B89AEF",
                    "-draw",
                    "roundrectangle 24,8 232,152 36,36",
                    str(source),
                ],
                check=True,
                capture_output=True,
                text=True,
            )

            first = subprocess.run(
                [
                    "python3",
                    str(SCRIPT),
                    "--source",
                    str(source),
                    "--output-dir",
                    str(output),
                    "--apple-background",
                    "#FADBC9",
                ],
                check=False,
                capture_output=True,
                text=True,
            )
            self.assertEqual(first.returncode, 0, first.stderr)
            self.assertEqual(
                {item.name for item in output.iterdir()},
                {"icon.png", "favicon.ico", "apple-icon.png"},
            )

            second = subprocess.run(
                [
                    "python3",
                    str(SCRIPT),
                    "--source",
                    str(source),
                    "--output-dir",
                    str(output),
                ],
                check=False,
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(second.returncode, 0)
            self.assertIn("without --force", second.stderr)

            replacement = subprocess.run(
                [
                    "python3",
                    str(SCRIPT),
                    "--source",
                    str(source),
                    "--output-dir",
                    str(output),
                    "--apple-background",
                    "#FADBC9",
                    "--force",
                ],
                check=False,
                capture_output=True,
                text=True,
            )
            self.assertEqual(replacement.returncode, 0, replacement.stderr)


if __name__ == "__main__":
    unittest.main()
