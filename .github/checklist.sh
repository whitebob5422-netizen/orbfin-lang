#!/usr/bin/env bash
# The issue with the checklist of the current version.
#   find               print its number, or nothing
#   open               open it from requirements/report/checklist.md
#   published PLACE    add the result of the published commit to it
# Needs GH_TOKEN, GITHUB_REPOSITORY and RUN, the address of the workflow run.
set -euo pipefail
version=$(node -p "require('./package.json').version")
title="確認チェックリスト $version"
report=requirements/report
find_issue() { gh issue list --repo "$GITHUB_REPOSITORY" --state all --limit 500 --json number,title,author |
  TITLE="$title" node -e 'const l=JSON.parse(require("fs").readFileSync(0,"utf8")).filter(i=>i.title===process.env.TITLE&&i.author.is_bot);if(l.length)console.log(Math.min(...l.map(i=>i.number)))'; }
open_issue() {
  { echo "このページは、版 $version の確認の記録です。main に入ったときに自動で作られます。"; echo
    echo "VS Code の拡張機能は、[この実行のページ]($RUN)の Artifacts にある vscode-extension から、公開の前に試せます。"; echo
    cat "$report/checklist.md"; } > "$report/issue.md"
  gh issue create --repo "$GITHUB_REPOSITORY" --title "$title" --body-file "$report/issue.md"
}
case "${1:-}" in
  find) find_issue ;;
  open) open_issue ;;
  published)
    number=$(find_issue)
    if [ -z "$number" ]; then number=$(open_issue | grep -oE '[0-9]+$'); fi
    left=$(gh issue view "$number" --repo "$GITHUB_REPOSITORY" --json body --jq '.body' | grep -c '^- \[ \]' || true)
    { echo "$2 に版 $version を公開しました。[公開の記録]($RUN)"; echo; echo "公開の直前の自動の確認:"; echo; cat "$report/summary.md"; echo
      echo "この時点で、人の確認が済んでいない項目は $left 件です。"; } > "$report/comment.md"
    gh issue comment "$number" --repo "$GITHUB_REPOSITORY" --body-file "$report/comment.md" ;;
  *) echo "Usage: checklist.sh find | open | published PLACE" >&2; exit 2 ;;
esac
