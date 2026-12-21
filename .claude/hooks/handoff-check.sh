#!/usr/bin/env bash
# Stop hook: reminds Claude to update PROJECT_HANDOFF.md when project files
# changed (uncommitted, or in commits after the handoff file last changed).
# Nags once per distinct state, never loops, and never fails the session.
input=$(cat)
[ "$(printf '%s' "$input" | jq -r '.stop_hook_active // false' 2>/dev/null)" = "true" ] && exit 0

cd "${CLAUDE_PROJECT_DIR:-$(pwd)}" 2>/dev/null || exit 0
git rev-parse --git-dir >/dev/null 2>&1 || exit 0

ignore='^(PROJECT_HANDOFF\.md|pnpm-lock\.yaml|\.claude/.*)$'

# Uncommitted changes (handoff edited in the working tree counts as updated).
status=$(git status --porcelain 2>/dev/null | cut -c4- | sed 's/.* -> //')
printf '%s\n' "$status" | grep -qx 'PROJECT_HANDOFF.md' && exit 0
dirty=$(printf '%s\n' "$status" | grep -vE "$ignore" | grep -v '^$')

# Commits since the handoff file was last committed.
last=$(git log -1 --format=%H -- PROJECT_HANDOFF.md 2>/dev/null)
if [ -n "$last" ]; then
  committed=$(git diff --name-only "$last" HEAD 2>/dev/null | grep -vE "$ignore")
else
  committed=$(git ls-files | grep -vE "$ignore" | head -5)
fi

[ -z "$dirty$committed" ] && exit 0

# Nag only once for the same state.
state=$(printf '%s|%s|%s' "$(git rev-parse HEAD 2>/dev/null)" "$dirty" "$committed" | sha1sum | cut -d' ' -f1)
marker="$(git rev-parse --git-dir)/handoff-hook-state"
[ "$(cat "$marker" 2>/dev/null)" = "$state" ] && exit 0
echo "$state" > "$marker" 2>/dev/null

files=$(printf '%s\n%s\n' "$dirty" "$committed" | grep -v '^$' | sort -u | head -15 | sed 's/^/  - /')
reason="Project files changed since PROJECT_HANDOFF.md was last updated:
$files
Per CLAUDE.md, update PROJECT_HANDOFF.md before finishing: refresh Section 1 (Current State) and append a dated entry to Section 2 (Session Log). No secrets. Commit it with the related work. If these changes are trivial (typo, formatting) or already logged, you may stop without updating."
jq -n --arg r "$reason" '{decision:"block", reason:$r}'
exit 0
