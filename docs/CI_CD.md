# ChowChurch CI/CD

| Environment | Website | Express API | Supabase project |
|---|---|---|---|
| Staging | [Open staging](https://chowchurch-team2-staging.vercel.app) | [Health check](https://chowchurch-team2-staging-api.vercel.app/api/health) | `chowchurch-staging` |
| Production | [Open production](https://chowchurch-team2-production.vercel.app) | [Health check](https://chowchurch-team2-production-api.vercel.app/api/health) | `chowchurch-production` |

The first staging deployment is available. Production has a built candidate awaiting the first approved release. The four Vercel projects are separate from the private demo. Data, user accounts and permissions stay in their original Team2 Supabase projects.

## Day-to-day workflow

1. Create a working branch and open a merge request. GitLab runs the repository checks on the merge request.
2. After the deployment jobs are enabled, merging to the protected `staging` branch runs checks and automatically builds both Vercel apps. The deployment job switches the staging URLs only after both builds pass. Find the job under **Build → Pipelines → the pipeline for your commit**. Verify the commit SHA and open the staging link above.
3. Verify sign-in, page refresh, sign-out, vendor details and menus using an approved Team2 staging account and test data. Report failures with the environment, commit SHA and steps to reproduce.
4. After staging acceptance, merge the reviewed version to `main`. If automatic deployment is enabled, `prepare-team2-production` builds the API and frontend without switching the public URLs. In the same pipeline, the authorised releaser runs `publish-team2-production` after confirming both candidates and the rollback targets. Earlier pipelines cannot publish a superseded commit.
5. Verify both production URLs and record the released commit, two Vercel deployment IDs, approval and smoke-test results. Confirm staging remains available.

## First-time setup and release

- Vercel uses Node 24 and two projects per environment. The frontend uses `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_API_BASE_URL`. The API uses `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `FRONTEND_ORIGIN`. Configure the **Production** slot of each Vercel project with the matching Team2 database and domains. Staging projects still use staging data in their own Production slots. Check both Supabase references and key pairings before release. Review any password reset or OAuth redirect changes with the Supabase owner.
- This proposal uses the Team2 Runner already executing repository checks, so it needs no new VM or GitLab repository read token. A Team2 maintainer creates/protects `staging`, checks `main` protection and confirms who may merge and release. Restrict jobs using deployment credentials to trusted protected branches/runners. Review deployment permission in the GitLab plan, and enforce the team's release approval process before enabling the production job.
- Provide a Vercel token restricted to the approved Team2 deployment scope. In **GitLab → Settings → CI/CD → Variables**, set `VERCEL_TOKEN` as masked, hidden and protected, set `VERCEL_SCOPE` to the verified scope, and set `VERCEL_DEPLOY_ENABLED=true` only after approval. Do not put the private demo token, a broad account token, or any Supabase secret key in GitLab. Keep verbose CI tracing off for credential-bearing jobs.
- After merge and setup, push an approved staging commit and verify GitLab records the deployment and Vercel serves that SHA on both staging URLs. Then prepare a production candidate from the accepted SHA and confirm the manual publish gate. The initial CLI deployments prove the apps and environment settings, while those two GitLab runs validate automatic delivery.

## Diagnose or roll back

- Start at **GitLab → Build → Pipelines**. Then open the matching Vercel project **Deployments → deployment → Build Logs**. Record which component failed and the source commit. A successful build alone does not indicate the stable domain moved.
- API and frontend promotion are sequential. If they get out of sync, compare the two current deployment IDs in Vercel, then restore the last compatible pair. Keep both previous deployment IDs with the release record. Restore database changes with a separate migration/backup plan.
- For local development, use Node 24, copy each `.env.example` to `.env`, use the approved staging configuration, and start `npm run dev` in both `backend/` and `frontend/`. Vite proxies `/api` to the local Express server on port 3000.
