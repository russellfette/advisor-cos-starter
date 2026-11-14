# Advisor chief of staff: state starter

A small database for a consulting firm's AI chief of staff, served to Claude as a custom connector.
It holds what chat memory loses: who owes what by when, an append-only log per client, every seat
run with its coverage count, and the used, edited or ignored tag on every output.

Part of the free playbook "The Advisor's AI Chief of Staff" by Decisive Finance. The examples use a
fictional firm, Cedar Row Advisory, and fictional clients.

## The one rule

The client comes from the credential, never from the caller. No tool takes a client id, and there is
no raw SQL path. A connector set up for Client Alpha cannot express a query that returns Client
Bravo's rows. `test/smoke.sh` proves it.

## What it is

- A Cloudflare Worker (`src/index.js`) speaking MCP over HTTP
- A Cloudflare D1 database (`migrations/`)
- Ten tools (`src/tools.js`): `whoami`, `list_open_items`, `add_open_item`, `set_item_status`,
  `log_event`, `recent_events`, `start_run`, `finish_run`, `tag_output`, `scorecard`
- One credential per client, carried in the connector URL. Only its hash is stored.

## Set it up (about 30 minutes)

You need Node 20 or later and a free Cloudflare account.

```bash
npm install
npx wrangler login
npx wrangler d1 create advisor-cos-state
```

Paste the printed `database_id` into `wrangler.toml`. Then create the tables. Skip the sample data
file in production by deleting `migrations/0002_sample_data.sql` first.

```bash
npx wrangler d1 migrations apply advisor-cos-state --remote
npx wrangler deploy
```

Add a client and mint its credential:

```bash
npx wrangler d1 execute advisor-cos-state --remote --command "INSERT INTO clients (slug, name) VALUES ('client-alpha', 'Client Alpha');"
node scripts/mint-token.mjs client-alpha
```

The script prints the token once, the connector URL, and the command that stores the hash. Run that
command. Keep the token in your password manager; anyone with the URL can read and write that
client's rows.

## Connect it to Claude

1. In Claude, open Settings, Connectors, and add a custom connector with the URL the script printed.
2. Name it after the client, for example "State: Client Alpha".
3. Enable it only in that client's project.
4. Put this line at the top of the project instructions: "Call whoami on the state connector first.
   If it does not return this client, stop."

Repeat per client. Eight clients means eight connectors.

## Test locally

```bash
npx wrangler d1 migrations apply advisor-cos-state --local
npx wrangler dev --local
```

Mint two tokens for `client-alpha` and `client-bravo` (the sample data creates both), store the
hashes with `--local` instead of `--remote`, then:

```bash
T1=<alpha token> T2=<bravo token> npm test
```

## Revoking a credential

```bash
npx wrangler d1 execute advisor-cos-state --remote --command "UPDATE credentials SET revoked = 1 WHERE label = 'client-alpha connector';"
```

## Limits and next steps

- The token in the URL is the simplest credential Claude's connector dialog accepts. It is fine for a
  small firm that controls who sees the URL. The stronger version is OAuth, where the Worker is its
  own authorization server and the client is pinned on a consent screen. Cloudflare's
  `workers-oauth-provider` library is the place to start.
- D1's free tier covers a small practice many times over. Check current Cloudflare pricing before
  relying on it.
- No client financials or personal data belong here. Store pointers and one-line summaries; the
  documents stay in their systems of record.

## License

MIT. Copyright 2026 Decisive Finance.
