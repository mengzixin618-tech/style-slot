#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
export O4_RESET_TOKEN="${O4_RESET_TOKEN:-$(.venv/bin/python -c 'import secrets; print(secrets.token_hex(24))')}"
export STYLE_SLOT_ADMIN_TOKEN="${STYLE_SLOT_ADMIN_TOKEN:-$(.venv/bin/python -c 'import secrets; print(secrets.token_hex(24))')}"
.venv/bin/python scripts/prepare_data.py
exec .venv/bin/python -m backend.server "$@"
