import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { spawnSync } from "node:child_process";

const ci = readFileSync(".gitlab-ci.yml", "utf8").replaceAll("\r\n", "\n");
const gate = branch => '$VERCEL_DEPLOY_ENABLED == "true" && $CI_PIPELINE_SOURCE == "push" && $CI_COMMIT_REF_PROTECTED == "true" && $CI_COMMIT_BRANCH == "' + branch + '"';

for (const [job, branch] of [
  ["deploy-team2-staging", "development"],
  ["prepare-team2-production", "main"],
  ["publish-team2-production", "main"],
]) {
  test(job + " only runs automatically on successful protected pushes", () => {
    const body = ci.split(job + ":\n")[1].split(/\n\S/)[0];
    assert.equal(body.split("  rules:\n")[1].split("\n  script:")[0].trim(),
      "- if: '" + gate(branch) + "'");
    assert.doesNotMatch(body, /allow_failure: true|when: manual/);
  });
}

for (const [target, branch] of [
  ["staging", "development"], ["production", "main"],
]) {
  for (const ref of ["development", "main", "staging", "feature/example"]) {
    test(target + " branch guard on " + ref, () => {
      // A missing working directory stops valid branches before any Vercel request.
      const result = spawnSync(process.execPath, ["scripts/vercel-deploy.mjs", "build", target], {
        encoding: "utf8", env: {
          PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
          CI_PROJECT_DIR: "missing-ci-test-directory", CI_COMMIT_SHA: "a".repeat(40),
          CI_COMMIT_BRANCH: ref, CI_DEFAULT_BRANCH: "main",
          VERCEL_API_TOKEN: "fake", VERCEL_FRONTEND_TOKEN: "fake",
        },
      });
      assert.equal(result.status, 1);
      assert.match(result.stderr, ref === branch ? /ENOENT/ : /Unexpected deployment branch/);
    });
  }
}
