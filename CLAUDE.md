# advisor-cos-starter: rules for any Claude session working in this repository

Last updated 2026-12-12. This repository is the public starter for an advisory firm's AI chief of
staff: a Cloudflare Worker and D1 database, served to Claude as a custom connector, one credential
per client. It goes with the free playbook "The Advisor's AI Chief of Staff" by Decisive Finance and
is MIT licensed. The repository is public: anything committed here is world-readable, permanently.

## How a change ships

- Open a draft pull request. A merge changes nothing live: this repository has no deploy from
  GitHub. Anyone using the starter deploys it themselves.
- Test: `npm test` (runs `test/smoke.sh`, which needs a local Worker with two minted tokens; see the
  "Test locally" section of `README.md`). If a cloud session cannot run it, say so in the pull
  request and do not claim it passed.
- Stays on the founder's Mac: any `wrangler` command (`login`, `d1`, `deploy`), any Cloudflare
  token, any secret, and every live test against the separate test Cloudflare account.
- Keep the one rule intact: the client comes from the credential, never from the caller. No tool
  takes a client id, and there is no raw SQL path.

## What never goes in this repository

- Anything confidential, in any file, commit message, pull request or test. The repository is public.
- A real client name, client data, a real database id (`wrangler.toml` must keep the
  `REPLACE_WITH_YOUR_DATABASE_ID` placeholder), a token, a Cloudflare account id, or a personal
  detail about anyone. Examples use the fictional firm and fictional clients already in the sample
  data; invent nothing that resembles a real client.
- Decisive Finance internal architecture, seat names or prompts beyond what the playbook publishes.

## Who approves

The founder approves every change. Any wording change that touches the playbook's published claims
follows OA canon and is OA's to approve.

## Writing rules, everywhere including code comments and commit messages

No em dashes, no en dashes, no spaced hyphen as a dash. Ranges use "to". US spelling. Absolute dates.
Define every abbreviation the first time. Never invent a figure, date, quote or name; if you did not
open the source, write "not found".

## Loose scripts in the repository root

All three are untracked and ignored by git, on the founder's Mac only. Do not delete any.

| Script | Status |
|---|---|
| `publish-repo-2026-11-13.sh` | Spent. Ran the leak scan and published this repository on 2026-11-13. |
| `deploy-live-test-2026-11-11.sh` | Presumed spent (dated 2026-11-11; run status not found). Live test on the separate test account; it prompts for that account's token. |
| `revoke-test-credentials-2026-11-14.sh` | Presumed spent (dated 2026-11-14; run status not found). Revokes the test connector credentials. |
