// Mint a connector credential for one client.
// Usage: node scripts/mint-token.mjs client-alpha
// Prints the token once (it is not stored anywhere) and the SQL that stores its hash.
import { randomBytes, createHash } from 'node:crypto';

const slug = process.argv[2];
if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
  console.error('Usage: node scripts/mint-token.mjs <client-slug>   (lowercase, hyphens)');
  process.exit(1);
}
const token = randomBytes(32).toString('base64url');
const hash = createHash('sha256').update(token).digest('hex');

console.log(`\nToken for ${slug} (shown once, keep it in your password manager):\n\n  ${token}\n`);
console.log('Connector URL:\n\n  https://<your-worker>.workers.dev/mcp/' + token + '\n');
console.log('Store the hash (run against your database):\n');
console.log(
  `  npx wrangler d1 execute advisor-cos-state --remote --command "INSERT INTO credentials (token_hash, client_id, label) SELECT '${hash}', id, '${slug} connector' FROM clients WHERE slug = '${slug}';"\n`
);
