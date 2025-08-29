#!/usr/bin/env bash
set -euo pipefail
REPO=income-margin-planner
USER=gitSITTI

git init
git add .
git commit -m "feat: initial dashboard export"
git branch -M main

# Create repo if it doesn't exist (requires gh CLI auth)
if gh repo view "$USER/$REPO" >/dev/null 2>&1; then
  echo "Repo exists. Setting remote..."
  git remote add origin "https://github.com/$USER/$REPO.git" || git remote set-url origin "https://github.com/$USER/$REPO.git"
else
  gh repo create "$USER/$REPO" --public --source=. --remote=origin --push
  exit 0
fi

git push -u origin main
