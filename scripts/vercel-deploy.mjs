import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const projects = {
  staging: { backend: "prj_lyz1E5q3funyLOmtaY3IMDQwdLsg", frontend: "prj_MsdFNwOxwcytVN4lAWVyeHYLd4z2" },
  production: { backend: "prj_rC5VyxhBdt7GNbP1FMV4cxBxOxb6", frontend: "prj_TFfNe86FQ0iVHOM5MALnMfbssrPU" },
};
const [action, target] = process.argv.slice(2);
const { CI_PROJECT_DIR, CI_COMMIT_SHA, CI_COMMIT_BRANCH, VERCEL_API_TOKEN, VERCEL_FRONTEND_TOKEN } = process.env;
const teamId = "team_enPxWEh0dNwSbB2vD9j66GTA";
const components = [
  { dir: "backend", framework: "express", suffix: "-api", token: VERCEL_API_TOKEN },
  { dir: "frontend", framework: "vite", suffix: "", token: VERCEL_FRONTEND_TOKEN },
];
const isDeploymentId = id => typeof id === "string" && /^dpl_[a-z0-9]+$/i.test(id);

function git(args) {
  return execFileSync("git", args, {
    cwd: CI_PROJECT_DIR, timeout: 20000, maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    stdio: ["ignore", "pipe", "ignore"],
  });
}

function checkLatestCommit() {
  const branch = target === "staging" ? "staging" : process.env.CI_DEFAULT_BRANCH;
  if (CI_COMMIT_BRANCH !== branch) throw new Error("Unexpected deployment branch.");
  const head = git(["ls-remote", "--exit-code", "origin", "refs/heads/" + branch]).toString().split(/\s/)[0];
  if (head !== CI_COMMIT_SHA) throw new Error("This is no longer the latest commit on the deployment branch.");
}

async function api(component, path, { body, headers = {}, method = "GET" } = {}) {
  const endpoint = new URL(path, "https://api.vercel.com");
  endpoint.searchParams.set("teamId", teamId);
  const response = await fetch(endpoint, {
    method, body, headers: { ...headers, Authorization: "Bearer " + component.token },
    signal: AbortSignal.timeout(30000), redirect: "error",
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const code = result?.error?.code;
    const detail = typeof code === "string" && /^[a-z0-9_-]{1,64}$/i.test(code) ? " (" + code + ")" : "";
    throw new Error(component.dir + " " + method + " " + endpoint.pathname + " returned HTTP " + response.status + detail);
  }
  return result;
}

async function uploadSource(component) {
  const entries = git(["ls-tree", "-rz", CI_COMMIT_SHA, "--", component.dir]).toString().split("\0").filter(Boolean);
  const files = [];
  for (const entry of entries) {
    const match = /^(100(?:644|755)) blob ([0-9a-f]{40})\t(.+)$/.exec(entry);
    if (!match || !match[3].startsWith(component.dir + "/")) throw new Error("Unsupported source entry in " + component.dir);
    const file = match[3].slice(component.dir.length + 1);
    if (file.split("/").some(part => part.startsWith(".") || ["node_modules", "dist", "coverage"].includes(part))) continue;
    const bytes = git(["cat-file", "blob", match[2]]);
    const sha = createHash("sha1").update(bytes).digest("hex");
    await api(component, "/v2/files", {
      method: "POST", body: bytes, headers: { "x-vercel-digest": sha, "Content-Type": "application/octet-stream" },
    });
    files.push({ file, sha, size: bytes.length });
  }
  if (!files.some(({ file }) => file === "package.json")) throw new Error("Missing package.json for " + component.dir);
  console.log("Uploaded " + files.length + " tracked files for " + component.dir + ".");
  return files;
}

async function build(component) {
  const id = projects[target][component.dir];
  const files = await uploadSource(component);
  const deployment = await api(component, "/v13/deployments", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      project: id, name: "chowchurch-team2-" + target + component.suffix,
      files, target: "production", autoAssignCustomDomains: false,
      projectSettings: { framework: component.framework, nodeVersion: "24.x", rootDirectory: null },
      meta: { sourceCommit: CI_COMMIT_SHA, sourceBranch: CI_COMMIT_BRANCH },
    }),
  });
  if (!isDeploymentId(deployment?.id)) throw new Error("Unexpected deployment response for " + component.dir);
  console.log(component.dir + " candidate: " + deployment.id);
  return deployment.id;
}

async function readCandidate(component, id) {
  if (!isDeploymentId(id)) throw new Error("Invalid candidate deployment ID.");
  const candidate = await api(component, "/v13/deployments/" + id);
  if (candidate?.projectId !== projects[target][component.dir] ||
      candidate.meta?.sourceCommit !== CI_COMMIT_SHA || candidate.target !== "production") {
    throw new Error("Candidate does not match the project, environment and commit.");
  }
  return candidate;
}

async function main() {
  if (!Object.hasOwn(projects, target) || !["build", "publish"].includes(action)) throw new Error("Invalid deployment action or environment.");
  if (!CI_PROJECT_DIR || !/^[a-f0-9]{40}$/.test(CI_COMMIT_SHA ?? "") ||
      components.some(component => !component.token)) throw new Error("Missing checked-out commit or environment deployment credentials.");
  checkLatestCommit();
  const directory = join(CI_PROJECT_DIR, ".deployments", target);
  const manifestPath = join(directory, "release.json");
  if (action === "build") {
    const ids = {};
    for (const component of components) ids[component.dir] = await build(component);
    const deadline = Date.now() + 12 * 60 * 1000;
    while (true) {
      const candidates = await Promise.all(components.map(component => readCandidate(component, ids[component.dir])));
      if (candidates.some(({ readyState }) => ["ERROR", "CANCELED"].includes(readyState))) throw new Error("A candidate build failed. No domains were switched.");
      if (candidates.every(({ readyState }) => readyState === "READY")) break;
      if (Date.now() >= deadline) throw new Error("Candidate builds did not finish before the deadline.");
      await sleep(5000);
    }
    checkLatestCommit();
    await mkdir(directory, { recursive: true });
    await writeFile(manifestPath, JSON.stringify({ commit: CI_COMMIT_SHA, ids }));
    console.log("Both candidates are ready for " + CI_COMMIT_SHA);
    return;
  }

  const { commit, ids } = JSON.parse(await readFile(manifestPath, "utf8"));
  if (commit !== CI_COMMIT_SHA) throw new Error("Release manifest is for a different commit.");
  for (const component of components) {
    if ((await readCandidate(component, ids[component.dir])).readyState !== "READY") throw new Error("Candidate is not ready.");
  }
  checkLatestCommit();
  for (const component of components) {
    const projectId = projects[target][component.dir];
    await api(component, "/v10/projects/" + projectId + "/promote/" + ids[component.dir], {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
    });
    console.log("Promoted " + component.dir + " " + ids[component.dir]);
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
