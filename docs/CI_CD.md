# ChowChurch CI/CD

| Environment | Website | Express API | Supabase project |
|---|---|---|---|
| Staging | [Open staging](https://chowchurch-team2-staging.vercel.app) | [Health check](https://chowchurch-team2-staging-api.vercel.app/api/health) | `chowchurch-staging` |
| Production | [Open production](https://chowchurch-team2-production.vercel.app) | [Health check](https://chowchurch-team2-production-api.vercel.app/api/health) | `chowchurch-production` |

The first staging deployment is available. Production has a built candidate awaiting the first approved release. The four Vercel projects are separate from the private demo. Data, user accounts and permissions stay in their original Team2 Supabase projects.

## Release readiness

| Check | Evidence or next action |
|---|---|
| GitLab checks | [Draft MR !13](https://eng-git.canterbury.ac.nz/cosc680-2026/team-2/-/merge_requests/13) and its Pipelines tab. |
| Staging application | Frontend and API deployed. Home and direct route requests returned HTTP 200. The API returned two vendors and 73 menu entries from Team2 staging, with the expected frontend origin. |
| Staging automatic deployment | [Pipeline #369892](https://eng-git.canterbury.ac.nz/cosc680-2026/team-2/-/pipelines/369892) ran after MR !15 merged into protected `staging`. The job promoted both deployments for commit `5656a535`. Both domains were verified against the new deployment IDs. |
| Production application | [Frontend candidate](https://vercel.com/cosc-680/chowchurch-team2-production/7xKnshUb2ztmFVA9gYMofxf7iFeT) and [API candidate](https://vercel.com/cosc-680/chowchurch-team2-production-api/SZA8t1EqTJHzKYcMAmPSzwVq5iJ3) reached Ready. The candidate API health check passed. The production domains are awaiting the first approved release. |
| Production release gate | The CI definition contains a manual publish job. Confirm it is available after a protected `main` pipeline builds both candidates, confirm domains remain on their prior versions until approval, then run the job with an authorised releaser. |
| Failed build | The [intentional staging failure](https://vercel.com/cosc-680/chowchurch-team2-staging/ELqwWydbpUhJFvMjt2XezPCb9kGM) recorded 110 passing tests and one intentional failure. Vercel stopped at the test command, and the staging frontend domain remained on the prior deployment. The trial file was built from a temporary copy and was never committed. |
| Staging rollback | Promoted same-source API `dpl_8Z2SXnNbmMTNT5VEuJFs7rtBmRez` and frontend `dpl_D9ME7fnNiCsPDToTnUXpjxPB72Zr`, then restored API `dpl_HXHkhyBc8g1mFhKd7wyNAWi4wDTN` and frontend `dpl_7X6tnBsdA2TEu1ktHi9vihBUPxyU`. The stable domains resolved to the restored IDs and health checks passed. This rehearsal changed deployment routing only. |

For the first live release, also verify login, session refresh and sign-out with an approved account in each environment. Keep database migrations and recovery separate from deployment rollback.

## Day-to-day workflow

1. Create a working branch and open a merge request. GitLab runs the repository checks on the merge request.
2. After the deployment jobs are enabled, merging to the protected `staging` branch runs checks and automatically builds both Vercel apps. The deployment job switches the staging URLs only after both builds pass. Find the job under **Build → Pipelines → the pipeline for your commit**. Verify the commit SHA and open the staging link above.
3. Verify sign-in, page refresh, sign-out, vendor details and menus using an approved Team2 staging account and test data. Report failures with the environment, commit SHA and steps to reproduce.
4. After staging acceptance, merge the reviewed version to `main`. If automatic deployment is enabled, `prepare-team2-production` builds the API and frontend without switching the public URLs. In the same pipeline, the authorised releaser runs `publish-team2-production` after confirming both candidates and the rollback targets. Earlier pipelines cannot publish a superseded commit.
5. Verify both production URLs and record the released commit, two Vercel deployment IDs, approval and smoke-test results. Confirm staging remains available.

## First-time setup and release

- Vercel uses Node 24 and two projects per environment. The frontend uses `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_API_BASE_URL`. The API uses `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `FRONTEND_ORIGIN`. Configure the **Production** slot of each Vercel project with the matching Team2 database and domains. Staging projects still use staging data in their own Production slots. Check both Supabase references and key pairings before release. Review any password reset or OAuth redirect changes with the Supabase owner.
- This proposal uses the Team2 Runner already executing repository checks, so it needs no new VM or GitLab repository read token. A Team2 maintainer creates/protects `staging`, checks `main` protection and confirms who may merge and release. Restrict jobs using deployment credentials to trusted protected branches/runners. Review deployment permission in the GitLab plan, and enforce the team's release approval process before enabling the production job.
- In Vercel **Account Settings → Tokens → Create Token**, open the `COSC680` scope and choose the exact project. Create four separate tokens as shown below. In **GitLab → Settings → CI/CD → Variables**, save each as **Masked and hidden** and **Protected** with the exact environment scope. Set `VERCEL_DEPLOY_ENABLED=true` only after credential setup, branch protection and team approval. Keep verbose tracing off for credential-bearing jobs.
- The workspace also contains the private demo. The token picker supports individual projects within that same workspace, so each Team2 token is scoped to a single project. Avoid the **All Projects** and **Full Account** options. Supabase credentials stay in the Vercel application settings.
- After merge and setup, push an approved staging commit and verify GitLab records the deployment and Vercel serves that SHA on both staging URLs. Then prepare a production candidate from the accepted SHA and confirm the manual publish gate. The initial CLI deployments prove the apps and environment settings, while those two GitLab runs validate automatic delivery.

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

The push pipeline for MR !13 ran verification only because `main` was still unprotected at the time. The branch is now protected. A new merge into `main` runs the production preparation job with the production-scoped project credentials. Check that preparation passes and record both candidate deployment IDs before running the manual publish job. Victor will run the first publish job after checking the candidates. The team should agree on its ongoing approval and release roles before expanding access.
