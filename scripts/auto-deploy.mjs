#!/bin/bash
# Auto-deploy: retry pushes until github.com is reachable, then verify.
cd /Users/luzhiyang/dev/hypercasual-game
for i in $(seq 1 40); do
  if curl -sS -o /dev/null -m 8 https://github.com/ 2>/dev/null; then
    echo "[deploy] github.com reachable, pushing..."
    git push origin main 2>&1 | tail -1
    git push -f origin gh-deploy-fix:gh-pages 2>&1 | tail -1
    echo "[deploy] pushed. verifying pages..."
    sleep 20
    gh api repos/l1onedontstop/tower-dash/pages --jq '.status + " | " + .html_url' 2>/dev/null
    echo "[deploy] DONE"
    exit 0
  fi
  echo "[deploy] github.com unreachable, retry $i/40 in 60s..."
  sleep 60
done
echo "[deploy] TIMEOUT after 40 attempts"
exit 1
