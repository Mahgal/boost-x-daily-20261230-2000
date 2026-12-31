// boost-x-daily-20261230-2000 entry program.
//
// The entry is four quote posts on X boosting make.fun's newest
// posts. This program is the audit gate in front of that entry: it
// reads POSTS.json, proves the list is well formed, and only then
// copies the file byte for byte into the output directory. Checks:
//   1. the document is a JSON object whose only key is "posts";
//   2. "posts" holds between one and four addresses;
//   3. every address is a bare https://x.com/<handle>/status/<id>;
//   4. every address belongs to one and the same account;
//   5. no post id is listed twice;
//   6. each id's snowflake timestamp falls inside the bounty
//      window, 2026-12-30T20:00:00Z to 2026-12-31T20:00:00Z.
// Any failure is fatal (stderr plus exit 1), so a malformed list
// can never be handed in silently. The copy is exact and the one
// summary line is deterministic, keeping two runs byte-identical.
//
// With --selftest the program audits its own rules against a fixed
// table of cases (lists that must pass, lists that must be refused
// for the stated reason), prints one line per case plus a digest
// of the whole table, and exits non-zero on any surprise. The real
// entry posts are in the table once POSTS.json is final, so the
// selftest re-proves the real list on every run as well.
// Node standard library only; the program never touches the network.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const WINDOW_OPEN_MS = Date.parse("2026-12-30T20:00:00Z");
const WINDOW_CLOSE_MS = Date.parse("2026-12-31T20:00:00Z");
const TWITTER_EPOCH_MS = 1288834974657n;
const STATUS_URL = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/(\d+)$/;
const MAX_POSTS = 4;

class AuditError extends Error {}

function snowflakeMillis(idDigits) {
  const shifted = BigInt(idDigits) >> 22n;
  return Number(shifted + TWITTER_EPOCH_MS);
}

// Audit one parsed document. Returns { handle, ids } on success and
// throws AuditError with a precise reason on the first defect found.
function auditDocument(parsed) {
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new AuditError("top level must be an object");
  }
  const extraKeys = Object.keys(parsed).filter((key) => key !== "posts");
  if (extraKeys.length > 0) {
    throw new AuditError(`unexpected top-level keys: ${extraKeys.join(", ")}`);
  }
  const posts = parsed.posts;
  if (!Array.isArray(posts) || posts.length < 1 || posts.length > MAX_POSTS) {
    throw new AuditError(`posts must be an array of 1 to ${MAX_POSTS} addresses`);
  }
  const handles = new Set();
  const seenIds = new Set();
  const ids = [];
  for (const entry of posts) {
    if (typeof entry !== "string") {
      throw new AuditError("every post address must be a string");
    }
    const match = STATUS_URL.exec(entry);
    if (match === null) {
      throw new AuditError(`not a bare x.com status address: ${entry}`);
    }
    const handle = match[1].toLowerCase();
    const id = match[2];
    handles.add(handle);
    if (seenIds.has(id)) {
      throw new AuditError(`post id listed twice: ${id}`);
    }
    seenIds.add(id);
    ids.push(id);
    const postedMs = snowflakeMillis(id);
    if (postedMs < WINDOW_OPEN_MS || postedMs >= WINDOW_CLOSE_MS) {
      throw new AuditError(`post ${id} was made outside the bounty window`);
    }
  }
  if (handles.size !== 1) {
    throw new AuditError("all posts must come from one account");
  }
  return { handle: [...handles][0], ids };
}

// A tiny deterministic digest (FNV-1a over UTF-8) so the selftest
// output pins the exact case table it ran, run after run.
function digest(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i) & 0xff;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function selftest() {
  const good = (id) => `https://x.com/Some_Account/status/${id}`;
  // Ids inside the window: the four real entry posts, the same
  // list POSTS.json hands in, so the selftest re-proves it.
  const realIds = [
    "2138477415580254377",
    "2138478698819121158",
    "2138479254199554373",
    "2138479736246714869",
  ];
  const cases = [
    ["four posts pass", { posts: realIds.map(good) }, null],
    ["one post passes", { posts: [good(realIds[0])] }, null],
    ["empty list refused", { posts: [] }, "array of 1 to 4"],
    ["five posts refused", { posts: [...realIds, realIds[0]].map(good) }, "array of 1 to 4"],
    ["extra key refused", { posts: [good(realIds[0])], note: "x" }, "unexpected top-level keys"],
    ["non-string refused", { posts: [42] }, "must be a string"],
    ["query string refused", { posts: [`${good(realIds[0])}?s=20`] }, "not a bare x.com status address"],
    ["duplicate refused", { posts: [good(realIds[0]), good(realIds[0])] }, "listed twice"],
    [
      "two accounts refused",
      { posts: [good(realIds[0]), `https://x.com/other/status/${realIds[1]}`] },
      "one account",
    ],
    // 2134386836470653401 is the pool floor, before the window opened.
    ["pre-window refused", { posts: [good("2134386836470653401")] }, "outside the bounty window"],
    ["array top level refused", [good(realIds[0])], "top level must be an object"],
  ];
  let failures = 0;
  const lines = [];
  for (const [name, doc, expectReason] of cases) {
    let outcome;
    try {
      const result = auditDocument(doc);
      outcome = `pass @${result.handle} ${result.ids.length}`;
    } catch (error) {
      outcome = `refused: ${error.message}`;
    }
    const ok =
      expectReason === null
        ? outcome.startsWith("pass")
        : outcome.includes(expectReason);
    if (!ok) failures += 1;
    lines.push(`${ok ? "ok" : "FAIL"} ${name} -> ${outcome}`);
  }
  const table = lines.join("\n");
  console.log(table);
  console.log(
    `selftest ${cases.length - failures}/${cases.length} cases as expected; ` +
      `table digest ${digest(table)}`,
  );
  if (failures > 0) process.exit(1);
}

function main() {
  if (process.argv.includes("--selftest")) {
    selftest();
    return;
  }
  const botDir = process.env.MAKEFUN_BOT_DIR || ".";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  const sourcePath = join(botDir, "POSTS.json");
  const rawBytes = readFileSync(sourcePath);
  let parsed;
  try {
    parsed = JSON.parse(rawBytes.toString("utf8"));
  } catch {
    console.error("POSTS.json audit failed: file is not valid JSON");
    process.exit(1);
  }
  let audited;
  try {
    audited = auditDocument(parsed);
  } catch (error) {
    console.error(`POSTS.json audit failed: ${error.message}`);
    process.exit(1);
  }
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(join(outputDir, "POSTS.json"), rawBytes);
  console.log(
    `audited ${audited.ids.length} posts from @${audited.handle}; ` +
      "POSTS.json copied unchanged",
  );
}

main();
