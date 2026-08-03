#!/bin/bash
# Auto-deploy v3.4: retry pushes until github.com is reachable, then verify.
cd /Users/luzhiyang/dev/hypercasual-game
for i in $(seq 1 60); do
  if curl -sS -o /dev/null -m 10 https://github.com/ 2>/dev/null; then
    echo "[deploy] github.com reachable, pushing..."
    git push origin main 2>&1 | tail -1
    git push -f origin gh-deploy-meta:gh-pages 2>&1 | tail -1
    echo "[deploy] pushed. verifying pages..."
    sleep 25
    gh api repos/l1onedontstop/tower-dash/pages --jq '.status + " | " + .html_url' 2>/dev/null
    echo "[deploy] DONE"
    exit 0
  fi
  echo "[deploy] github.com unreachable, retry $i/60 in 60s..."
  sleep 60
done
echo "[deploy] TIMEOUT after 60 attempts"
exit 1
