#!/usr/bin/env node
// `npm run backup` — commit and push your professional context to git.
//
// Only data/profile.yml and data/experience/ are git-tracked (everything else
// in data/ — applications, candidates, postings, logs, exports, the browser
// profile — stays local). This stages just those, commits them with a
// timestamp, and pushes. Safe to run anytime: it does nothing when there is
// nothing to back up, and if the push fails (e.g. offline) the commit is still
// saved locally for a later `git push`.
import { execSync } from "node:child_process";

const PATHS = ["data/profile.yml", "data/experience"];
const git = (cmd) => execSync(`git ${cmd}`, { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
const lastLine = (e) => ((e.stderr?.toString() || e.message || "").toString().trim().split("\n").pop() || "").trim();

try {
  git(`add -- ${PATHS.join(" ")}`);
  const staged = git(`diff --cached --name-only -- ${PATHS.join(" ")}`);
  if (!staged) {
    console.log("✓ Nothing to back up — your profile and experience are already in sync with git.");
    process.exit(0);
  }
  const n = staged.split("\n").filter(Boolean).length;
  const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
  git(`commit -m "backup: profile + experience (${stamp})" -- ${PATHS.join(" ")}`);
  const hash = git("rev-parse --short HEAD");
  try {
    git("push");
    console.log(`✓ Backed up ${n} file(s) and pushed to GitHub (commit ${hash}).`);
  } catch (e) {
    console.log(`✓ Committed ${n} file(s) locally (commit ${hash}), but the push failed:`);
    console.log(`  ${lastLine(e)}`);
    console.log("  Run `git push` once you're back online — your work is already committed.");
    process.exit(1);
  }
} catch (e) {
  console.error("Backup failed:", lastLine(e) || e);
  process.exit(1);
}
