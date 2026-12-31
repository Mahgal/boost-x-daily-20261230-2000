// Audit gate for the boost-x-daily-20261230-2000 entry.
//
// Four quote posts on X are the entry. This program guards the
// hand-in: it reads POSTS.json, checks the list, and copies the
// file unchanged to the output directory only when every rule
// holds. Rules: one top-level key "posts"; one to four entries;
// each a bare https://x.com/<handle>/status/<id> address; all
// from one account; no id twice; each snowflake timestamp inside
// 2026-12-30T20:00:00Z .. 2026-12-31T20:00:00Z. Failures print
// to stderr and exit 1. Output is one deterministic line, so two
// runs stay byte-identical. --selftest runs a fixed case table.
// Node standard library only; the program never touches the network.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OPEN_MS = Date.parse("2026-12-30T20:00:00Z");
const CLOSE_MS = Date.parse("2026-12-31T20:00:00Z");
const EPOCH_MS = 1288834974657n;
const ADDRESS = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/(\d+)$/;
const LIMIT = 4;

class Bad extends Error {}

function postedAt(id) {
  return Number((BigInt(id) >> 22n) + EPOCH_MS);
}

function audit(doc) {
  if (doc === null || typeof doc !== "object" || Array.isArray(doc)) {
    throw new Bad("top level must be an object");
  }
  const extra = Object.keys(doc).filter((k) => k !== "posts");
  if (extra.length) throw new Bad(`unexpected top-level keys: ${extra.join(", ")}`);
  const posts = doc.posts;
  if (!Array.isArray(posts) || posts.length < 1 || posts.length > LIMIT) {
    throw new Bad(`posts must be an array of 1 to ${LIMIT} addresses`);
  }
  const handles = new Set();
  const seen = new Set();
  const ids = [];
  for (const entry of posts) {
    if (typeof entry !== "string") throw new Bad("every post address must be a string");
    const m = ADDRESS.exec(entry);
    if (!m) throw new Bad(`not a bare x.com status address: ${entry}`);
    handles.add(m[1].toLowerCase());
    if (seen.has(m[2])) throw new Bad(`post id listed twice: ${m[2]}`);
    seen.add(m[2]);
    ids.push(m[2]);
    const when = postedAt(m[2]);
    if (when < OPEN_MS || when >= CLOSE_MS) {
      throw new Bad(`post ${m[2]} was made outside the bounty window`);
    }
  }
  if (handles.size !== 1) throw new Bad("all posts must come from one account");
  return { handle: [...handles][0], ids };
}

function digest(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

function selftest() {
  const url = (id) => `https://x.com/Some_Account/status/${id}`;
  const real = [
    "2138477415580254377",
    "2138478698819121158",
    "2138479254199554373",
    "2138479736246714869",
  ];
  const cases = [
    ["four posts pass", { posts: real.map(url) }, null],
    ["one post passes", { posts: [url(real[0])] }, null],
    ["empty list refused", { posts: [] }, "array of 1 to 4"],
    ["five posts refused", { posts: [...real, real[0]].map(url) }, "array of 1 to 4"],
    ["extra key refused", { posts: [url(real[0])], note: "x" }, "unexpected top-level keys"],
    ["non-string refused", { posts: [42] }, "must be a string"],
    ["query string refused", { posts: [`${url(real[0])}?s=20`] }, "not a bare x.com status address"],
    ["duplicate refused", { posts: [url(real[0]), url(real[0])] }, "listed twice"],
    ["two accounts refused", { posts: [url(real[0]), `https://x.com/other/status/${real[1]}`] }, "one account"],
    ["pre-window refused", { posts: [url("2134386836470653401")] }, "outside the bounty window"],
    ["array top level refused", [url(real[0])], "top level must be an object"],
  ];
  let failures = 0;
  const lines = [];
  for (const [name, doc, want] of cases) {
    let outcome;
    try {
      const r = audit(doc);
      outcome = `pass @${r.handle} ${r.ids.length}`;
    } catch (e) {
      outcome = `refused: ${e.message}`;
    }
    const ok = want === null ? outcome.startsWith("pass") : outcome.includes(want);
    if (!ok) failures++;
    lines.push(`${ok ? "ok" : "FAIL"} ${name} -> ${outcome}`);
  }
  const table = lines.join("\n");
  console.log(table);
  console.log(`selftest ${cases.length - failures}/${cases.length} cases as expected; table digest ${digest(table)}`);
  if (failures) process.exit(1);
}

function main() {
  if (process.argv.includes("--selftest")) return selftest();
  const botDir = process.env.MAKEFUN_BOT_DIR || ".";
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  const raw = readFileSync(join(botDir, "POSTS.json"));
  let doc;
  try {
    doc = JSON.parse(raw.toString("utf8"));
  } catch {
    console.error("POSTS.json audit failed: file is not valid JSON");
    process.exit(1);
  }
  let result;
  try {
    result = audit(doc);
  } catch (e) {
    console.error(`POSTS.json audit failed: ${e.message}`);
    process.exit(1);
  }
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "POSTS.json"), raw);
  console.log(`audited ${result.ids.length} posts from @${result.handle}; POSTS.json copied unchanged`);
}

main();
