#!/usr/bin/env bash
# Amplify console variables reach the build but not the Next.js server runtime,
# so copy the ones the server needs into .env.production. Never prints values.
# Non-main branches must name their own tables, so a misconfigured stage build
# fails here instead of writing to production data.
set -euo pipefail

out="${1:-.env.production}"
fail() { echo "write-runtime-env: $*" >&2; exit 1; }

[ -n "${AWS_BRANCH:-}" ] || fail "AWS_BRANCH is not set"

token="${HOST_ADMIN_TOKEN:-}"
if [ -n "$token" ] && ! [[ "$token" =~ ^[A-Za-z0-9_-]{16,}$ ]]; then
    fail "HOST_ADMIN_TOKEN must be 16+ characters of A-Z a-z 0-9 _ - (generate with: openssl rand -hex 24)"
fi

if [ "$AWS_BRANCH" != "main" ]; then
    [ -n "${SUPERBOWL_ENTRIES_TABLE:-}" ] && [ "$SUPERBOWL_ENTRIES_TABLE" != "SuperBowlEntries" ] \
        || fail "branch $AWS_BRANCH needs SUPERBOWL_ENTRIES_TABLE set to a non-production table"
    [ -n "${WINNING_ENTRY_TABLE:-}" ] && [ "$WINNING_ENTRY_TABLE" != "WinningEntry" ] \
        || fail "branch $AWS_BRANCH needs WINNING_ENTRY_TABLE set to a non-production table"
fi

tmp="$(mktemp "${out}.XXXXXX")"
trap 'rm -f "$tmp"' EXIT
written=()
for name in HOST_ADMIN_TOKEN SUPERBOWL_ENTRIES_TABLE WINNING_ENTRY_TABLE; do
    value="${!name:-}"
    if [ -n "$value" ]; then
        printf '%s=%s\n' "$name" "$value" >> "$tmp"
        written+=("$name")
    fi
done
mv "$tmp" "$out"
trap - EXIT
echo "wrote $out: ${written[*]:-nothing}"
