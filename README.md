# ChowChurch · Team 2

ChowChurch helps customers find food trucks, browse menus and track orders. Vendor staff use the order queue to manage incoming orders.

## Where to test

- [Staging](https://chowchurch-team2-staging.vercel.app) updates after successful merges into `development`. Use approved Staging accounts and test data.
- [Staff order queue](https://chowchurch-team2-staging.vercel.app/vendors/1/orders) requires a staff account assigned to vendor 1. Ask the team privately for access.
- [Production](https://chowchurch-team2-production.vercel.app) serves the approved release. Keep test orders on Staging.

## Contributing

Start each feature from the latest `main`. Replace the example branch name with your own.

```sh
git fetch origin
git switch -c feature/menu-filter origin/main
# Commit your changes, then publish your branch.
git push -u origin HEAD
```

1. Open a merge request **into `development`**. Check the target before submitting. Feature MRs run verification only.
2. Get a review and fix failed checks. A Maintainer merges the MR. The resulting pipeline tests the merged code and deploys the API and frontend to Staging.
3. Check the deployed commit in [GitLab Environments](https://eng-git.canterbury.ac.nz/cosc680-2026/team-2/-/environments). Verify the story’s acceptance criteria on Staging and record the results.
4. At sprint end, the team reviews a `development` → `main` release MR. Once the new CI configuration reaches `main`, merging authorizes automatic publication after checks pass. Keep `development` when merging.

The legacy `staging` branch still has its old deployment job. Do not target it or retry its deployments.

See the [CI/CD guide](docs/CI_CD.md) for rollout status, environment configuration, smoke tests and rollback.

## Local checks

Use Node.js 24. Install dependencies with `npm ci` in both `backend` and `frontend`. Follow the [environment setup](docs/CI_CD.md#environment-setup) and keep local credentials out of Git.

| Directory | Command |
|---|---|
| Repository root | `node --test scripts/deployment.test.mjs` (on branches containing the new CI configuration) |
| `backend` | `npm test` |
| `frontend` | `npm test` then `npm run build` |
