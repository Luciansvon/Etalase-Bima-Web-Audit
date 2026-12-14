# Deploy Audit Bridge to Etalase Bima

The Drop Box submits authorized defensive review findings. Inbox access, status updates,
and exports require the separate admin passcode. Findings are untrusted text and must
be reviewed by a person. This integration does not run audits or execute findings.
The audit pages are unlinked and excluded from indexing; this does not replace auth.

1. Authenticate Wrangler with the owner’s Cloudflare account. Confirm that the
   existing Pages project is `etalase-bima`; do not create a new public site.
2. Create or identify a dedicated D1 database. Replace the placeholder D1 ID in
   `wrangler.toml`. For preview, use a separate database ID and separate credentials.
   Apply the migration with
   `npx wrangler@4.173.1 d1 migrations apply etalase-audit-db --remote`
   using the config for the intended environment.
3. Configure encrypted `AI_SUBMIT_PASS`, `ADMIN_PASS`, and `IP_HASH_SALT` for
   each environment. Generate independent random values. Do not put them in Git,
   public messages or agent prompts (share only the submit credential as necessary
   with an approved reviewer, via a private channel). Rotate when no longer needed.
4. Run `npm test` and `npm run test:audit`. From the repository root deploy via
   `npx wrangler@4.173.1 pages deploy dist --project-name etalase-bima --branch audit-bridge-preview`.
   Static-only dashboard uploads of the `dist` folder will omit the Functions.
5. On preview, verify homepage, catalogue, Drop Box, admin authentication, submit
   receipt, inbox status and export with synthetic data. Recheck the correct
   independent production D1 binding and secrets. Deploy using the confirmed
   production branch, then verify the live site and keep the previous deployment
   available for rollback. All future deploys need to include the Functions.

## Dashboard direct upload

For Dashboard uploads, create a temporary copy of `dist`, then bundle the
Advanced Mode entry into that copy. Upload a ZIP of the *contents* of that
copy. Keep `_worker.js` at the ZIP root. Never upload only the static site,
and never include local secrets, the D1 database, or exports in the ZIP.

```sh
npx --yes esbuild@0.27.3 scripts/audit-dashboard-worker.mjs --bundle --format=esm --platform=neutral --outfile=/path/to/dist-copy/_worker.js
```

## Reusable AI submission link

Unlock Audit Inbox, choose **Buat link tetap**, and save **Salin prompt Gemini**
in the private Task. It can send multiple review reports without admin access.
The link remains valid until **Cabut link** or **Ganti link tetap**, which
invalidates the previous reusable link. Save the generated prompt when shown;
only a hash of the token is stored in D1. The authenticated management route
initializes its own small D1 table. The same report posted through the same link
on the same UTC day returns the previous receipt rather than a second batch.
The signed 24-hour single-use invitation remains a separate option.

## Issue or draft PR from Inbox

Only project `etalase-bima` routes to `Luciansvon/Etalase-Bima-Web-Audit`.
An admin previews the exact public text or file edit before submitting. Plain
suggested fixes go to Issue. Without an integration secret, Issue opens a
prefilled GitHub draft for the signed-in owner. To publish directly or open
draft PRs, set `ETALASE_GITHUB_TOKEN` as an encrypted Production secret,
restricted to this one repository with Issues, Pull requests, and Contents
write permissions. Do not grant workflow write, administration, or access to
other repos. No endpoint merges, runs a patch, or updates the default branch.
Draft PR scope is deliberately limited to small edits of selected existing UI
or docs files. For a patch, send this as `suggested_fix`:

```text
ETALASE_PATCH_V1
{"path":"src/index.template.html","base_sha":"<current 40-char Git blob SHA>","before":"<exact unique source text>","after":"<replacement>"}
```

A stale or non-unique edit is rejected rather than converted silently. A draft
PR still requires review in GitHub; possible CI policies are managed there.
