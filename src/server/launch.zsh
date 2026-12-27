#!/bin/zsh
LAUNCHER="${0:A}"
cd -- "${LAUNCHER:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
PY="$(command -v python3.12 || command -v python3)"
if [[ -z "$PY" ]] || ! "$PY" -I -c 'import sys;sys.exit(sys.version_info < (3, 10))'; then
  echo '新芽 xinya 需要 Python 3.10 或更新版本。也可直接打开同目录下的 HTML 离线使用。'
  exit 1
fi
exec "$PY" -I -u - "$LAUNCHER" "$@" <<'XINYA_PY_EOF'
