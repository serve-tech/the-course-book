/**
 * Load suggested course photos into the curators' review queue (decision
 * 2026-12-09). Each suggestion is checked against the catalog and
 * Wikimedia Commons; curators then approve or dismiss it on /curate.
 * Nothing here sets a course's photo.
 *
 * Usage: pnpm photos:propose <suggestions.json> [--remote]
 *
 * DATABASE_URL comes from the shell or `.env`. A database that is not on
 * this machine is refused unless `--remote` is given, so production is only
 * changed on purpose. The file's shape is `suggestionsFileSchema` in
 * `photos/propose.ts`; committed files live in `photos/proposals/`. A
 * relative path is read from the directory the command was run in.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { createDatabase } from "../src/db/client";
import { createCommonsClient } from "../src/services/commons";
import { databaseEnv } from "../src/services/env";
import { parseSuggestions, proposePhotos, SuggestionOutcome, type Suggestion } from "./photos/propose";
import { isLocalDatabaseUrl } from "./seed/local";

const USAGE = "Usage: pnpm photos:propose <suggestions.json> [--remote]";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

let parsed: { values: { remote: boolean }; positionals: string[] };
try {
  parsed = parseArgs({ options: { remote: { type: "boolean", default: false } }, allowPositionals: true });
} catch (error) {
  fail(`${error instanceof Error ? error.message : String(error)}\n${USAGE}`);
}
const [path, ...extra] = parsed.positionals;
if (!path || extra.length) fail(USAGE);

let suggestions: Suggestion[];
try {
  // pnpm runs this in apps/api; INIT_CWD is where the command was typed.
  suggestions = parseSuggestions(readFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), path), "utf8"));
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

const { DATABASE_URL } = databaseEnv();
const host = new URL(DATABASE_URL).host;
if (!isLocalDatabaseUrl(DATABASE_URL) && !parsed.values.remote) fail(`DATABASE_URL points at ${host}, not this machine. Add --remote to change it.`);

const { db, pool } = createDatabase(DATABASE_URL);
try {
  const results = await proposePhotos(db, createCommonsClient(), suggestions);
  for (const result of results) console.log(`${result.outcome.padEnd(17)} ${result.course}  ${result.file}`);
  const added = results.filter((result) => result.outcome === SuggestionOutcome.Added).length;
  console.log(`${String(added)} of ${String(results.length)} added to the review queue (${host})`);
} finally {
  await pool.end();
}
