#!/usr/bin/env bash
set -euo pipefail

action=${1:?Provide build or publish}
target=${2:?Provide staging or production}
case "$target" in
  staging|production) ;;
  *) echo "Unknown environment: $target" >&2; exit 1 ;;
esac

: "${VERCEL_API_TOKEN:?Missing Vercel token for this environment's API project}"
: "${VERCEL_FRONTEND_TOKEN:?Missing Vercel token for this environment's frontend project}"
: "${VERCEL_SCOPE:?Missing Team2 Vercel scope}"
: "${CI_COMMIT_SHA:?Missing GitLab commit}"
: "${CI_COMMIT_BRANCH:?Missing GitLab branch}"
state="$CI_PROJECT_DIR/.deployments/$target"

vercel() {
  local token=$1
  shift
  npx --yes vercel@66.6.0 "$@" --scope "$VERCEL_SCOPE" --token "$token"
}

check_latest_commit() {
  local latest
  latest=$(git ls-remote --exit-code origin "refs/heads/$CI_COMMIT_BRANCH" | cut -f1)
  if [[ "$latest" != "$CI_COMMIT_SHA" ]]; then
    echo "This pipeline is no longer the latest commit on $CI_COMMIT_BRANCH." >&2
    exit 1
  fi
}

build() {
  local directory=$1 project=$2 output=$3 token=$4 deployment
  deployment=$(cd "$directory" && vercel "$token" deploy --prod --skip-domain --yes --json \
    --project "$project" --meta "sourceCommit=$CI_COMMIT_SHA")
  node --input-type=module -e '
    import { readFileSync } from "node:fs";
    const { deployment } = JSON.parse(readFileSync(0, "utf8"));
    if (deployment?.readyState !== "READY" || !/^dpl_[A-Za-z0-9]+$/.test(deployment.id)) {
      throw new Error("Vercel did not return a ready deployment.");
    }
    console.log(deployment.id);
  ' <<< "$deployment" > "$output"
}

case "$action" in
  build)
    check_latest_commit
    mkdir -p "$state"
    build backend "chowchurch-team2-$target-api" "$state/api" "$VERCEL_API_TOKEN"
    build frontend "chowchurch-team2-$target" "$state/frontend" "$VERCEL_FRONTEND_TOKEN"
    printf '%s\n' "$CI_COMMIT_SHA" > "$state/commit"
    ;;
  publish)
    check_latest_commit
    [[ $(cat "$state/commit") == "$CI_COMMIT_SHA" ]]
    api_id=$(cat "$state/api")
    frontend_id=$(cat "$state/frontend")
    [[ "$api_id" =~ ^dpl_[A-Za-z0-9]+$ && "$frontend_id" =~ ^dpl_[A-Za-z0-9]+$ ]]
    vercel "$VERCEL_API_TOKEN" promote "$api_id" --yes
    vercel "$VERCEL_FRONTEND_TOKEN" promote "$frontend_id" --yes
    ;;
  *) echo "Unknown action: $action" >&2; exit 1 ;;
esac
