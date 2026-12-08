# ChowChurch CI/CD

| Environment | Website | Express API | Supabase project |
|---|---|---|---|
| Staging | [Open staging](https://chowchurch-team2-staging.vercel.app) | [Health check](https://chowchurch-team2-staging-api.vercel.app/api/health) | `chowchurch-staging` |
| Production | [Open production](https://chowchurch-team2-production.vercel.app) | [Health check](https://chowchurch-team2-production-api.vercel.app/api/health) | `chowchurch-production` |

The deployment rules below take effect on each branch when it contains this configuration. The evidence table records earlier deployments.

## Release readiness

| Check | Evidence or next action |
|---|---|
| GitLab checks | [Draft MR !13](https://eng-git.canterbury.ac.nz/cosc680-2026/team-2/-/merge_requests/13) and its Pipelines tab. |
| Staging application | Frontend and API deployed. Home and direct route requests returned HTTP 200. The API returned two vendors and 73 menu entries from Team2 staging, with the expected frontend origin. |
| Staging automatic deployment | [Pipeline #369892](https://eng-git.canterbury.ac.nz/cosc680-2026/team-2/-/pipelines/369892) ran after MR !15 merged into protected `staging`. The job promoted both deployments for commit `5656a535`. Both domains were verified against the new deployment IDs. |
| Production application | [Frontend candidate](https://vercel.com/cosc-680/chowchurch-team2-production/7xKnshUb2ztmFVA9gYMofxf7iFeT) and [API candidate](https://vercel.com/cosc-680/chowchurch-team2-production-api/SZA8t1EqTJHzKYcMAmPSzwVq5iJ3) reached Ready. The candidate API health check passed. The production domains are awaiting the first approved release. |
| Production release gate | Team approval moves to the release MR. Verify automatic publication on the first approved release. |
| Failed build | The [intentional staging failure](https://vercel.com/cosc-680/chowchurch-team2-staging/ELqwWydbpUhJFvMjt2XezPCb9kGM) recorded 110 passing tests and one intentional failure. Vercel stopped at the test command, and the staging frontend domain remained on the prior deployment. The trial file was built from a temporary copy and was never committed. |
| Staging rollback | Promoted same-source API `dpl_8Z2SXnNbmMTNT5VEuJFs7rtBmRez` and frontend `dpl_D9ME7fnNiCsPDToTnUXpjxPB72Zr`, then restored API `dpl_HXHkhyBc8g1mFhKd7wyNAWi4wDTN` and frontend `dpl_7X6tnBsdA2TEu1ktHi9vihBUPxyU`. The stable domains resolved to the restored IDs and health checks passed. This rehearsal changed deployment routing only. |

For the first live release, also verify login, session refresh and sign-out with an approved account in each environment. Keep database migrations and recovery separate from deployment rollback.

## Day-to-day workflow

1. Branch from updated `main` into `feature/*`. Open an MR to `development`. Review the diff and require passing checks. MR pipelines cannot deploy.
2. Merging into protected `development` triggers checks and automatic Staging deployment when enabled. Confirm the pipeline SHA and both Vercel deployments. Leave the legacy `staging` branch frozen. Its older CI can still deploy if pushed to or retried.
3. A story is done once review and CI pass and a reviewer verifies every acceptance criterion on Staging. Check sign-in, refresh, sign-out, vendor details and menus with test data. Record the SHA and results. Fix failures through a new MR.
4. At sprint end, review the `development` → `main` MR. Confirm the reviewed head still matches Staging, re-test changes and record both rollback IDs before approval. Merging authorizes release. After checks pass, GitLab prepares both candidates and publishes automatically. A failed publish fails the pipeline.
5. Verify both production URLs and record the released commit, two Vercel deployment IDs, approval and smoke-test results. Confirm staging remains available.

## First-time setup and release

- Vercel uses Node 24 and two projects per environment. The frontend uses `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_API_BASE_URL`. The API uses `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `FRONTEND_ORIGIN`. Configure the **Production** slot of each Vercel project with the matching Team2 database and domains. Staging projects still use staging data in their own Production slots. Check both Supabase references and key pairings before release. Review any password reset or OAuth redirect changes with the Supabase owner.
- Protect development and main. Disable direct pushes and force pushes. Restrict main merges to authorised releasers. Freeze pushes and merges on legacy staging before cutover. Keep protected runners and environment-scoped credentials. Cancel obsolete deploy pipelines before switching.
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

## Staging acceptance run

The first protected staging run reached the deployment job, but Vercel CLI returned HTTP 404 while loading user information with a project-scoped token. The deployment job now uses Vercel project APIs directly and uploads only tracked application files from the pipeline commit. It creates both candidates without assigning domains, verifies that both builds are ready and belong to the current commit, then promotes the API and frontend.

The successful [staging deployment job](https://eng-git.canterbury.ac.nz/cosc680-2026/team-2/-/jobs/1324695) promoted API `dpl_2vLmdyrEGFnEc9eMoqpbNVck5L38` and frontend `dpl_43zi3vbkUMyE84oAHaMu6rs3T8tb`. The stable frontend returned HTTP 200, and the API health check and vendor reads passed.

## First production release

MR !13 ran verification only while main was unprotected. Verify branch protection before enabling automatic publication.
