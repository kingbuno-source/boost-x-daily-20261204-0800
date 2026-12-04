// Boost X Dec 4 — entry checker for make.fun bounty boost-x-daily-20261204-0800.
//
// What this does, in plain terms: it reads POSTS.json (the up-to-4 X posts
// that answer @makefunai's pool posts), checks every address is a real,
// public post address from one single X account, and writes two files into
// the output directory: a normalised copy of the list (posts.json) and a
// short human summary (report.txt). It never touches the network and it
// only uses the Node standard library.
//
// The four pool posts this entry answers, and the play code every reply
// must carry, are written down here so the entry is self-describing.
// The replies themselves live in POSTS.json, which starts as an empty
// placeholder and is filled in once the four replies are posted.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// Every reply must carry this play code (code 0 of 4 for this bounty).
const PLAY_CODE = "makefun-tandem-hemlock-orchard";

// The four @makefunai pool posts this entry answers, newest first.
// Floor post for the pool is 2127815299768492175; every post below is at
// or above it, an original post by @makefunai (not a repost or a reply).
const POOL_POSTS = [
  "https://x.com/makefunai/status/2128745973161902250",
  "https://x.com/makefunai/status/2128683009801175095",
  "https://x.com/makefunai/status/2128616750208221626",
  "https://x.com/makefunai/status/2128576452794986530",
];

const MAX_POSTS = 4;
const HANDLE_PATTERN = /^[A-Za-z0-9_]{1,15}$/;
const ID_PATTERN = /^[0-9]+$/;

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

// Split one post address into its handle and numeric id.
// Accepted shapes:
//   https://x.com/<handle>/status/<id>
//   https://twitter.com/<handle>/status/<id>
// Anything else (including the handle-less /i/web/status/<id> form, which
// cannot be tied to an account) is refused.
function splitPostAddress(address) {
  if (typeof address !== "string") {
    fail(`post address is not a string: ${JSON.stringify(address)}`);
  }
  let rest = null;
  for (const host of ["https://x.com/", "https://twitter.com/"]) {
    if (address.startsWith(host)) {
      rest = address.slice(host.length);
      break;
    }
  }
  if (rest === null) {
    fail(`post address must start with https://x.com/ or https://twitter.com/: ${address}`);
  }
  // X sometimes appends a query string or a fragment to a copied address
  // (for example ?s=20); those carry no post identity, so drop them before
  // splitting. A trailing slash is likewise ignored.
  rest = rest.split("?")[0].split("#")[0];
  const parts = rest.split("/").filter((p) => p.length > 0);
  if (parts.length === 4 && parts[0] === "i" && parts[1] === "web" && parts[2] === "status") {
    fail(
      `post address has no account in it, so it cannot be tied to one X account: ${address}`,
    );
  }
  if (parts.length === 3 && parts[1] === "status") {
    const [handle, _tag, id] = parts;
    if (!HANDLE_PATTERN.test(handle)) {
      fail(`bad X handle in post address: ${address}`);
    }
    if (!ID_PATTERN.test(id)) {
      fail(`bad numeric post id in post address: ${address}`);
    }
    return { handle, id };
  }
  fail(`post address is not a <handle>/status/<id> address: ${address}`);
}

function main() {
  const botDir = process.env.MAKEFUN_BOT_DIR || ".";
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "out";

  let raw;
  try {
    raw = readFileSync(join(botDir, "POSTS.json"), "utf8");
  } catch (err) {
    fail(`cannot read POSTS.json in ${botDir}: ${err.message}`);
  }
  let doc;
  try {
    doc = JSON.parse(raw);
  } catch (err) {
    fail(`POSTS.json is not valid JSON: ${err.message}`);
  }
  if (!doc || !Array.isArray(doc.posts)) {
    fail(`POSTS.json must be an object with a "posts" array`);
  }
  const posts = doc.posts;
  if (posts.length > MAX_POSTS) {
    fail(`at most ${MAX_POSTS} posts, got ${posts.length}`);
  }

  const seen = new Set();
  const parsed = posts.map((address) => {
    const entry = splitPostAddress(address);
    if (seen.has(entry.id)) {
      fail(`the same post id appears twice: ${entry.id}`);
    }
    seen.add(entry.id);
    return entry;
  });

  const handles = new Set(parsed.map((p) => p.handle));
  if (handles.size > 1) {
    fail(`all posts must come from one X account, found: ${[...handles].join(", ")}`);
  }
  const account = parsed.length > 0 ? parsed[0].handle : null;

  // Normalise to x.com addresses, ordered by post id so the output is
  // identical on every run for the same input.
  const ordered = [...parsed].sort((a, b) => {
    if (a.id.length !== b.id.length) return a.id.length - b.id.length;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  const normalised = ordered.map((p) => `https://x.com/${p.handle}/status/${p.id}`);

  mkdirSync(outDir, { recursive: true });
  writeFileSync(
    join(outDir, "posts.json"),
    JSON.stringify({ posts: normalised }, null, 2) + "\n",
    "utf8",
  );

  const lines = [];
  lines.push("Boost X Dec 4 — entry summary");
  lines.push(`bounty: boost-x-daily-20261204-0800`);
  lines.push(`play code: ${PLAY_CODE}`);
  lines.push(`pool posts this entry answers (${POOL_POSTS.length}):`);
  for (const url of POOL_POSTS) lines.push(`  ${url}`);
  if (parsed.length === 0) {
    lines.push(`replies handed in: 0 (placeholder — POSTS.json is still empty)`);
  } else {
    lines.push(`replies handed in: ${parsed.length}`);
    lines.push(`replying account: @${account}`);
    for (const url of normalised) lines.push(`  ${url}`);
  }
  writeFileSync(join(outDir, "report.txt"), lines.join("\n") + "\n", "utf8");

  console.log(
    parsed.length === 0
      ? "ok: POSTS.json is the empty placeholder (0 posts)"
      : `ok: ${parsed.length} post(s) from @${account}, written to ${outDir}`,
  );
}

main();
