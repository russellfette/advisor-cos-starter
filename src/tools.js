// Tool surface. Every handler receives clientId from the credential, never from args.
// A tool that accepts a client id argument, or runs caller-supplied SQL, is a defect.

const str = (description) => ({ type: 'string', description });
const int = (description) => ({ type: 'integer', description });

export const TOOLS = [
  {
    name: 'whoami',
    description: 'Return the client this connector is scoped to. Call first on every pass and stop if it is not the client you are working on.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_open_items',
    description: 'List open items (commitments and follow-ups) for this client, oldest due date first.',
    inputSchema: { type: 'object', properties: { status: { type: 'string', enum: ['open', 'done', 'dropped'], description: 'Default open' } } },
  },
  {
    name: 'add_open_item',
    description: 'Record a commitment: what is owed, by whom, by when, and where it was said.',
    inputSchema: {
      type: 'object',
      properties: { title: str('What is owed'), owner: str('The person who owes it'), due: str('YYYY-MM-DD, optional'), source: str('Where it came from: meeting, email, date') },
      required: ['title', 'owner', 'source'],
    },
  },
  {
    name: 'set_item_status',
    description: 'Close or drop an open item.',
    inputSchema: {
      type: 'object',
      properties: { id: int('Open item id'), status: { type: 'string', enum: ['open', 'done', 'dropped'] } },
      required: ['id', 'status'],
    },
  },
  {
    name: 'log_event',
    description: 'Append an event to this client log. Append only: to correct one, log a new event with replaces set to the old id.',
    inputSchema: {
      type: 'object',
      properties: {
        actor: str('Person or seat name'),
        type: { type: 'string', enum: ['decision', 'status', 'obligation', 'fact', 'correction'] },
        statement: str('One sentence'),
        source: str('Where it came from'),
        replaces: int('Event id this corrects, optional'),
      },
      required: ['actor', 'type', 'statement', 'source'],
    },
  },
  {
    name: 'recent_events',
    description: 'Most recent events for this client, newest first.',
    inputSchema: { type: 'object', properties: { limit: int('Default 20, maximum 100') } },
  },
  {
    name: 'start_run',
    description: 'Open a seat run. Returns a run id to pass to finish_run.',
    inputSchema: { type: 'object', properties: { seat: str('Seat name, e.g. follow-up-sweep') }, required: ['seat'] },
  },
  {
    name: 'finish_run',
    description: 'Close a run with its coverage: how many items full coverage meant (expected) and how many it handled (processed). A run that processed fewer than expected is marked short.',
    inputSchema: {
      type: 'object',
      properties: { run_id: int('From start_run'), expected: int('Full coverage count'), processed: int('Handled count'), note: str('Optional') },
      required: ['run_id', 'expected', 'processed'],
    },
  },
  {
    name: 'tag_output',
    description: 'Record what a human did with an output: used, edited or ignored.',
    inputSchema: {
      type: 'object',
      properties: { output_ref: str('Draft id, page link or short label'), tag: { type: 'string', enum: ['used', 'edited', 'ignored'] }, run_id: int('Optional') },
      required: ['output_ref', 'tag'],
    },
  },
  {
    name: 'scorecard',
    description: 'Last 30 days for this client: runs by status, coverage, and the tag mix with edit rate.',
    inputSchema: { type: 'object', properties: {} },
  },
];

const need = (args, keys) => {
  for (const k of keys) if (args[k] === undefined || args[k] === null || args[k] === '') throw new Error(`Missing ${k}`);
};

export async function callTool(db, client, name, args = {}) {
  const cid = client.id;
  switch (name) {
    case 'whoami':
      return { client: client.slug, name: client.name };

    case 'list_open_items': {
      const status = args.status || 'open';
      const { results } = await db
        .prepare('SELECT id, title, owner, due, status, source, created_at FROM open_items WHERE client_id = ? AND status = ? ORDER BY due IS NULL, due, id')
        .bind(cid, status).all();
      return { count: results.length, items: results };
    }

    case 'add_open_item': {
      need(args, ['title', 'owner', 'source']);
      const r = await db
        .prepare('INSERT INTO open_items (client_id, title, owner, due, source) VALUES (?, ?, ?, ?, ?) RETURNING id')
        .bind(cid, args.title, args.owner, args.due || null, args.source).first();
      return { id: r.id };
    }

    case 'set_item_status': {
      need(args, ['id', 'status']);
      const r = await db
        .prepare("UPDATE open_items SET status = ?, updated_at = datetime('now') WHERE id = ? AND client_id = ?")
        .bind(args.status, args.id, cid).run();
      if (!r.meta.changes) throw new Error('No such item for this client');
      return { id: args.id, status: args.status };
    }

    case 'log_event': {
      need(args, ['actor', 'type', 'statement', 'source']);
      if (args.replaces) {
        const old = await db.prepare('SELECT id FROM events WHERE id = ? AND client_id = ?').bind(args.replaces, cid).first();
        if (!old) throw new Error('replaces must name an event for this client');
      }
      const r = await db
        .prepare('INSERT INTO events (client_id, actor, type, statement, source, replaces) VALUES (?, ?, ?, ?, ?, ?) RETURNING id')
        .bind(cid, args.actor, args.type, args.statement, args.source, args.replaces || null).first();
      return { id: r.id };
    }

    case 'recent_events': {
      const limit = Math.min(Math.max(parseInt(args.limit || 20, 10), 1), 100);
      const { results } = await db
        .prepare('SELECT id, ts, actor, type, statement, source, replaces FROM events WHERE client_id = ? ORDER BY ts DESC, id DESC LIMIT ?')
        .bind(cid, limit).all();
      return { count: results.length, events: results };
    }

    case 'start_run': {
      need(args, ['seat']);
      const r = await db.prepare('INSERT INTO runs (client_id, seat) VALUES (?, ?) RETURNING id').bind(cid, args.seat).first();
      return { run_id: r.id };
    }

    case 'finish_run': {
      need(args, ['run_id', 'expected', 'processed']);
      const status = args.processed >= args.expected ? 'ok' : 'short';
      const r = await db
        .prepare("UPDATE runs SET finished_at = datetime('now'), expected = ?, processed = ?, status = ?, note = ? WHERE id = ? AND client_id = ? AND status = 'running'")
        .bind(args.expected, args.processed, status, args.note || null, args.run_id, cid).run();
      if (!r.meta.changes) throw new Error('No open run with that id for this client');
      return { run_id: args.run_id, status, coverage: `${args.processed} of ${args.expected}` };
    }

    case 'tag_output': {
      need(args, ['output_ref', 'tag']);
      const r = await db
        .prepare('INSERT INTO feedback (client_id, run_id, output_ref, tag) VALUES (?, ?, ?, ?) RETURNING id')
        .bind(cid, args.run_id || null, args.output_ref, args.tag).first();
      return { id: r.id };
    }

    case 'scorecard': {
      const runs = (await db
        .prepare("SELECT status, COUNT(*) n, SUM(expected) expected, SUM(processed) processed FROM runs WHERE client_id = ? AND started_at >= datetime('now','-30 days') GROUP BY status")
        .bind(cid).all()).results;
      const tags = (await db
        .prepare("SELECT tag, COUNT(*) n FROM feedback WHERE client_id = ? AND ts >= datetime('now','-30 days') GROUP BY tag")
        .bind(cid).all()).results;
      const t = Object.fromEntries(tags.map((x) => [x.tag, x.n]));
      const total = (t.used || 0) + (t.edited || 0) + (t.ignored || 0);
      return {
        runs,
        tags: t,
        edit_rate: total ? Math.round(((t.edited || 0) / total) * 100) + '%' : 'no tags yet',
        warning: total === 0 ? 'No outputs tagged in 30 days. The feedback loop is not running.' : undefined,
      };
    }

    default:
      throw new Error(`Unknown tool ${name}`);
  }
}
