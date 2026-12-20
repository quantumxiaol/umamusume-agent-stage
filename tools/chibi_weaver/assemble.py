"""Standalone entry for the illustrated cast. Default selection is the entire class."""

import sys

from chibi_weaver.cast.commands import app

if __name__ == "__main__":
    args = sys.argv[1:]
    if not any(v.split("=")[0] in ("--slug", "--job", "--all") for v in args):
        args.append("--all")
    app(["build", *args])
