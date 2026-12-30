#!/bin/zsh -l
cd "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
url='http://127.0.0.1:5173/'
if curl -fs --max-time 2 "$url" | grep -q 'BranchKit · 分支编辑器'; then
  open "${url}?story=wenxian"
else
  exec node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173 --strictPort --open '/?story=wenxian'
fi
