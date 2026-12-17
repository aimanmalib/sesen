import type Database from "better-sqlite3";

/**
 * Schema migrations, applied in order and tracked in SQLite's `user_version`.
 * A migration is never edited after it ships; changes go in a new entry.
 * Rule for later entries: never rebuild a table that has children (DROP TABLE + CASCADE loses rows).
 * Amounts are integers in shannons (1 CKB = 100,000,000 shannons). Times are integers in Unix milliseconds.
 */
export const MIGRATIONS: readonly string[] = [
  `
  create table workers (
    id integer primary key,
    pseudonym text not null,
    node_pubkey text not null unique,
    ckb_address text,
    status text not null default 'active' check (status in ('active', 'blocked')),
    guest integer not null default 0,
    invite_code text,
    token_hash text not null unique,
    created_at integer not null
  );
  create table invite_codes (
    code text primary key,
    label text not null default '',
    uses_left integer not null check (uses_left >= 0),
    created_at integer not null
  );
  create table seeds (
    id integer primary key,
    worker_id integer not null references workers(id),
    tx_hash text,
    amount integer not null check (amount > 0),
    status text not null check (status in ('pending', 'sent', 'confirmed', 'failed')),
    ip text,
    created_at integer not null
  );
  create table channels (
    id integer primary key,
    worker_id integer not null references workers(id),
    channel_id text unique,
    funding_tx_hash text,
    status text not null,
    created_at integer not null
  );
  create table requesters (
    id integer primary key,
    name text not null,
    token_hash text not null unique,
    created_at integer not null
  );
  create table batches (
    id integer primary key,
    requester_id integer not null references requesters(id),
    template text not null,
    pay integer not null check (pay > 0),
    redundancy integer not null check (redundancy >= 1),
    status text not null check (status in ('draft', 'running', 'paused', 'ended')),
    created_at integer not null
  );
  create table items (
    id integer primary key,
    batch_id integer not null references batches(id),
    content text not null,
    gold_answer text
  );
  create index items_batch on items(batch_id);
  create table tasks (
    id integer primary key,
    batch_id integer not null references batches(id),
    worker_id integer not null references workers(id),
    status text not null check (status in ('requested', 'locked', 'submitted', 'passed', 'failed', 'abandoned', 'expired')),
    payment_hash text not null unique,
    preimage text not null,
    amount integer not null check (amount > 0),
    fee integer not null check (fee >= 0),
    invoice text,
    requested_at integer not null,
    expires_at integer not null,
    locked_at integer,
    decided_at integer,
    paid_at integer,
    refunded_at integer,
    reason text
  );
  create unique index tasks_one_active_per_worker on tasks(worker_id) where status in ('requested', 'locked', 'submitted');
  create table task_items (
    task_id integer not null references tasks(id),
    item_id integer not null references items(id),
    position integer not null,
    primary key (task_id, item_id)
  );
  create table answers (
    task_id integer not null references tasks(id),
    item_id integer not null references items(id),
    value text not null,
    ms integer not null check (ms >= 0),
    primary key (task_id, item_id)
  );
  create table ledger_tx (
    id integer primary key,
    kind text not null,
    ref text not null,
    created_at integer not null
  );
  create table ledger_entries (
    tx_id integer not null references ledger_tx(id),
    account text not null,
    amount integer not null check (amount <> 0)
  );
  create index ledger_entries_account on ledger_entries(account);
  create table events (
    id integer primary key,
    at integer not null,
    kind text not null,
    ref text not null,
    data text not null default '{}'
  );
  `,
  // 2: eligibility quiz result kept on the worker (PRD 3.1 step 2). Added columns only; no table is rebuilt.
  `
  alter table workers add column quiz_passed_at integer;
  `,
  // 3: three task kinds (PRD 7) and the per-kind practice quiz. Only T2 batches existed before, hence the default.
  // A worker who was already paid for a T2 task has shown the skill, so that counts as T2 practice passed.
  `
  alter table batches add column kind text not null default 'T2' check (kind in ('T1', 'T2', 'T3'));
  create table worker_skills (
    worker_id integer not null references workers(id),
    kind text not null check (kind in ('T1', 'T2', 'T3')),
    passed_at integer not null,
    primary key (worker_id, kind)
  );
  insert into worker_skills (worker_id, kind, passed_at)
    select t.worker_id, 'T2', min(t.decided_at) from tasks t where t.status = 'passed' group by t.worker_id;
  `,
  // 4: requester workspaces (PRD 3.2 Requester). A batch gets the requester's own name; a Fiber invoice from the
  // platform node adds money to a workspace once it is paid. Added columns and a new table only.
  `
  alter table batches add column name text not null default '';
  create table funding_invoices (
    id integer primary key,
    requester_id integer not null references requesters(id),
    payment_hash text not null unique,
    invoice text not null,
    amount integer not null check (amount > 0),
    status text not null check (status in ('open', 'paid', 'closed')),
    created_at integer not null,
    expires_at integer not null,
    paid_at integer
  );
  create index funding_invoices_requester on funding_invoices(requester_id);
  `,
  // 5: switches the admin screen changes at run time (PRD 6.3: pause from the admin screen). A new table only.
  `
  create table settings (
    key text primary key,
    value text not null,
    updated_at integer not null
  );
  `,
  // 6: pilot mode (PRD 8.1). A pilot invite code asks for consent on the first screen; the consent time sits on the
  // worker; the five-question survey keeps one row per worker. Added columns and a new table only.
  `
  alter table invite_codes add column pilot integer not null default 0;
  alter table workers add column consent_at integer;
  create table survey_responses (
    worker_id integer primary key references workers(id),
    answers text not null,
    created_at integer not null
  );
  `,
  // 7: direct channel funding (PRD 3.4 S2). A seed row is either a separate seed transfer ('seed') or the seed wallet's
  // share of a channel funding transaction the worker's node built ('channel'). An added column only.
  `
  alter table seeds add column kind text not null default 'seed' check (kind in ('seed', 'channel'));
  `,
  // 8: requester withdrawals (PRD 3.4 S3). The platform node pays an invoice from the requester's own Fiber node; the
  // amount sits in lock:withdraw:<id> until the node reports the payment. A new table only.
  `
  create table withdrawals (
    id integer primary key,
    requester_id integer not null references requesters(id),
    payment_hash text not null unique,
    invoice text not null,
    amount integer not null check (amount > 0),
    status text not null check (status in ('pending', 'paid', 'failed')),
    created_at integer not null,
    settled_at integer
  );
  create index withdrawals_requester on withdrawals(requester_id);
  `,
  // 9: a batch kept for people (ADR 0032). Scripted live checks (workers named smoke-...) are never served it, and
  // people are served it before other batches. An added column only.
  `
  alter table batches add column people_only integer not null default 0;
  `,
];

/**
 * Down steps for a rollback (deploy/deploy.sh --rollback): DOWN[v] undoes migration v (1-based), so an older build,
 * which refuses a newer schema, can start again. Only the data the undone migration added is lost. Migrations 1-5
 * shipped before this map and have no down step; a rollback that would need one is refused.
 */
export const DOWN: Readonly<Record<number, string>> = {
  9: `
  alter table batches drop column people_only;
  `,
  8: `
  drop table withdrawals;
  `,
  7: `
  alter table seeds drop column kind;
  `,
  6: `
  drop table survey_responses;
  alter table workers drop column consent_at;
  alter table invite_codes drop column pilot;
  `,
};

/** Steps the schema back to version `to`, newest first, each in one transaction. Returns the version reached. */
export function downgrade(db: Database.Database, to: number): number {
  const current = db.pragma("user_version", { simple: true }) as number;
  if (!Number.isInteger(to) || to < 0 || to > current) throw new Error(`cannot step schema ${current} down to ${to}`);
  for (let v = current; v > to; v--) if (DOWN[v] === undefined) throw new Error(`migration ${v} has no down step; refusing`);
  for (let v = current; v > to; v--) {
    db.transaction(() => {
      db.exec(DOWN[v] as string);
      db.pragma(`user_version = ${v - 1}`);
    })();
  }
  return to;
}

export function migrate(db: Database.Database): number {
  const current = db.pragma("user_version", { simple: true }) as number;
  if (current > MIGRATIONS.length) {
    throw new Error(`database schema ${current} is newer than this build (${MIGRATIONS.length}); refusing to start`);
  }
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v] as string);
      db.pragma(`user_version = ${v + 1}`);
    })();
  }
  return MIGRATIONS.length;
}
