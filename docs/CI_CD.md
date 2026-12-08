# ChowChurch CI/CD

| Environment | Website | Express API | Supabase project |
|---|---|---|---|
| Staging | [Open staging](https://chowchurch-team2-staging.vercel.app) | [Health check](https://chowchurch-team2-staging-api.vercel.app/api/health) | `chowchurch-staging` |
| Production | [Open production](https://chowchurch-team2-production.vercel.app) | [Health check](https://chowchurch-team2-production-api.vercel.app/api/health) | `chowchurch-production` |

## Rollout status · 8 December 2026

| Trigger | Expected result | Evidence |
|---|---|---|
| Merge request | Deployment policy tests, backend tests, frontend tests and build. No deployment. | [MR !44 pipeline](https://eng-git.canterbury.ac.nz/cosc680-2026/team-2/-/pipelines/370128) passed. |
| Protected `development` push after merge | `deploy-team2-staging` builds and promotes both services after verification. | [Job 1325753](https://eng-git.canterbury.ac.nz/cosc680-2026/team-2/-/jobs/1325753) promoted both services for `58aeeb89`. Home, cart and API health responded. Vendor listing still failed in the browser. |
| Protected `main` push after release approval | `prepare-team2-production` builds both candidates. `publish-team2-production` uses the same pipeline’s manifest and runs automatically on success. | At cutover, `main` at `a88926a` still used manual publication. The first release MR carrying this configuration enables automatic publication **on that merge**. Verify it before declaring rollout complete. |

The deployment jobs require a push pipeline on the matching protected branch and `VERCEL_DEPLOY_ENABLED=true`. A successful MR pipeline alone does not publish anything. A superseded branch head fails the deployment check.

## Day-to-day workflow

1. Branch from updated `main` into `feature/*`. Open an MR to `development`. Review the diff and require passing checks. MR pipelines cannot deploy.
2. Merging into protected `development` triggers checks and automatic Staging deployment when enabled. Confirm the pipeline SHA and both Vercel deployments. Do not target the legacy `staging` branch. Its older CI can still deploy if pushed to or retried.
3. A story is done once review and CI pass and a reviewer verifies every acceptance criterion on Staging. Check sign-in, refresh, sign-out, vendor details and menus with test data. Record the SHA and results. Fix failures through a new MR.
4. At sprint end, review the `development` → `main` MR. Confirm the reviewed head still matches Staging, re-test changes and record both rollback IDs before approval. Merging authorizes release. After checks pass, GitLab prepares both candidates and publishes automatically. A failed publish fails the pipeline.
5. Verify both production URLs and record the released commit, two Vercel deployment IDs, approval and smoke-test results. Confirm staging remains available.

## Environment setup

- Vercel uses Node 24 and two projects per environment. The frontend uses `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_API_BASE_URL`. The API uses `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `FRONTEND_ORIGIN`. Configure the **Production** slot of each Vercel project with the matching Team2 database and domains. Staging projects still use staging data in their own Production slots. Check both Supabase references and key pairings before release. Review any password reset or OAuth redirect changes with the Supabase owner.
- Protect development and main. Disable direct pushes and force pushes. Restrict main merges to authorised releasers. The legacy `staging` branch remains writable by authorised roles. Avoid merges and retries there to prevent replacing the current Staging deployment. Keep protected runners and environment-scoped credentials. Cancel obsolete deploy pipelines before switching.
- In Vercel **Account Settings → Tokens → Create Token**, open the `COSC680` scope and choose the exact project. Create four separate tokens as shown below. In **GitLab → Settings → CI/CD → Variables**, save each as **Masked and hidden** and **Protected** with the exact environment scope. Set `VERCEL_DEPLOY_ENABLED=true` only after credential setup, branch protection and team approval. Keep verbose tracing off for credential-bearing jobs.
- The workspace also contains the private demo. The token picker supports individual projects within that same workspace, so each Team2 token is scoped to a single project. Avoid the **All Projects** and **Full Account** options. Supabase credentials stay in the Vercel application settings.
- Verify both Staging URLs after the development merge. Verify production only after the approved release MR. If either promotion fails, check both domains and restore the previous pair as needed.

| Vercel token project | GitLab variable | Environment scope |
|---|---|---|
| `chowchurch-team2-staging-api` | `VERCEL_API_TOKEN` | `staging` |
| `chowchurch-team2-staging` | `VERCEL_FRONTEND_TOKEN` | `staging` |
| `chowchurch-team2-production-api` | `VERCEL_API_TOKEN` | `production` |
| `chowchurch-team2-production` | `VERCEL_FRONTEND_TOKEN` | `production` |

## Diagnose or roll back

- Start at **GitLab → Build → Pipelines**. Then open the matching Vercel project **Deployments → deployment → Build Logs**. Record which component failed and the source commit. A successful build alone does not indicate the stable domain moved.
- API and frontend promotion are sequential. If they get out of sync, compare the two current deployment IDs in Vercel, then restore the last compatible pair. Keep both previous deployment IDs with the release record. Restore database changes with a separate migration/backup plan.
- To restore a known previous version, use **Vercel → the relevant project → Deployments** and select the prior live deployment. Use **Rollback**, or run `vercel rollback <deployment-id> --scope <approved-scope>` as an authorised maintainer. Verify the API's `/api/health`, the frontend, a direct application route and vendor/menu reads after restoring the pair.
- For local development, use Node 24, copy each `.env.example` to `.env`, use the approved staging configuration, and start `npm run dev` in both `backend/` and `frontend/`. Vite proxies `/api` to the local Express server on port 3000.

## Staging smoke test and troubleshooting

Check the browser as well as the API. Open the homepage, `/cart`, `/vendors` and a vendor menu. Confirm the list loads and verify the API’s `/api/health` and `/api/vendors` responses. Use a test account for protected routes.

If the list fails, inspect the request URL and content type in the browser Network panel. The frontend and API have separate origins. A request to the frontend’s `/api/vendors` can return the HTML app shell with HTTP 200. The API endpoint should return JSON. Use the configured `VITE_API_BASE_URL` for API requests and check the frontend build settings before changing credentials.

## Release checks

Before merging, confirm the tested development SHA, the release diff, team approval, environment scopes and both rollback IDs. Stop if an acceptance criterion fails. Keep the shared development branch. After merging, check the new main pipeline and confirm both promoted deployments match its commit. Verify the public homepage, login, session refresh, sign-out and read-only menu browsing.

## Historical recovery evidence

The first protected staging run reached the deployment job, but Vercel CLI returned HTTP 404 while loading user information with a project-scoped token. The deployment job now uses Vercel project APIs directly and uploads only tracked application files from the pipeline commit. It creates both candidates without assigning domains, verifies that both builds are ready and belong to the current commit, then promotes the API and frontend.

The successful [staging deployment job](https://eng-git.canterbury.ac.nz/cosc680-2026/team-2/-/jobs/1324695) promoted API `dpl_2vLmdyrEGFnEc9eMoqpbNVck5L38` and frontend `dpl_43zi3vbkUMyE84oAHaMu6rs3T8tb`. The stable frontend returned HTTP 200, and the API health check and vendor reads passed.

The [intentional staging failure](https://vercel.com/cosc-680/chowchurch-team2-staging/ELqwWydbpUhJFvMjt2XezPCb9kGM) recorded 110 passing tests and one intentional failure. Vercel stopped at the test command, and the staging frontend domain remained on the prior deployment. The trial file was built from a temporary copy and was never committed.

Promoted same-source API `dpl_8Z2SXnNbmMTNT5VEuJFs7rtBmRez` and frontend `dpl_D9ME7fnNiCsPDToTnUXpjxPB72Zr`, then restored API `dpl_HXHkhyBc8g1mFhKd7wyNAWi4wDTN` and frontend `dpl_7X6tnBsdA2TEu1ktHi9vihBUPxyU`. The stable domains resolved to the restored IDs and health checks passed. This rehearsal changed deployment routing only.
