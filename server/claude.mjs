// Spawn `claude -p` as a child process. Used for posting extraction +
// CV/CL tailoring. Pattern is the same as career-ops-new/batch/batch-runner.sh.
//
// We instruct prompts to wrap structured output in <<<JSON>>>…<<</JSON>>>
// sentinels so we can parse robustly past the model's pre/postamble.
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { recordCall } from "./trace.mjs";

export class ClaudeUnavailable extends Error {
  constructor(msg) { super(msg); this.name = "ClaudeUnavailable"; this.kind = "ClaudeUnavailable"; }
}
export class ClaudeFailure extends Error {
  constructor(msg, stderr) { super(msg); this.name = "ClaudeFailure"; this.kind = "ClaudeFailure"; this.stderr = stderr; }
}
export class ClaudeJsonParseError extends Error {
  constructor(msg, raw) { super(msg); this.name = "ClaudeJsonParseError"; this.kind = "ClaudeJsonParseError"; this.raw = raw; }
}

const DEFAULT_TIMEOUT = Number(process.env.CLAUDE_TIMEOUT_MS || 180_000);
const CLAUDE_BIN      = process.env.CLAUDE_BIN || "claude";

/**
 * @param {object} opts
 * @param {string} opts.systemPromptFile - path to a Markdown system prompt
 * @param {string} opts.userMessage      - prompt text passed as the positional arg
 * @param {boolean} [opts.expectJson]    - parse JSON between <<<JSON>>>…<<</JSON>>>
 * @param {number}  [opts.timeoutMs]
 * @param {string}  [opts.tools]         - built-in tools allowed for this call (default none)
 * @returns {Promise<string|object>}
 */
export async function claudeOneShot({ systemPromptFile, userMessage, expectJson = false, timeoutMs = DEFAULT_TIMEOUT, tools = "" }) {
  // Every call is recorded for the Run History page (see trace.mjs).
  const promptPath = systemPromptFile ? resolvePromptFile(systemPromptFile) : null;
  let expandedPrompt = null;
  try { expandedPrompt = promptPath ? readFileSync(promptPath, "utf8") : null; } catch {}
  const startedAt = Date.now();
  const io = { stdout: null, stderr: "", usage: null };
  try {
    const result = await runClaude({ promptPath, userMessage, expectJson, timeoutMs, io, tools });
    await recordCall({ promptFile: systemPromptFile, expandedPrompt, userMessage, stdout: io.stdout, usage: io.usage, startedAt, endedAt: Date.now(), expectJson });
    return result;
  } catch (err) {
    await recordCall({ promptFile: systemPromptFile, expandedPrompt, userMessage, stdout: io.stdout, usage: io.usage, stderr: io.stderr, error: err, startedAt, endedAt: Date.now(), expectJson });
    throw err;
  }
}

// How the CLI is launched. Every call here is one question, one answer: it
// needs no tools, no MCP servers, no skills and none of this repo's own
// CLAUDE.md. Launched the default way, Claude Code adds all of those to every
// call: measured 18 Dec 2026 at ~51,000 tokens per call against ~750 lean,
// which was more than the prompt and the experience text put together.
// Lean mode therefore:
//   --system-prompt-file      our prompt IS the system prompt (not appended
//                             to Claude Code's coding-agent prompt)
//   --tools ""                no built-in tools
//   --strict-mcp-config       no MCP servers
//   --disable-slash-commands  no skills / commands
//   --setting-sources user    no project CLAUDE.md or project settings (user
//                             settings stay, so sign-in and model are unchanged)
//   --no-session-persistence  no transcript saved under ~/.claude
// CLAUDE_LEAN=off restores the old launch (append + everything loaded).
// --output-format json wraps the answer in an envelope that carries the real
// token usage, which is saved with the trace.
const LEAN = String(process.env.CLAUDE_LEAN || "").toLowerCase() !== "off";
// `tools`: built-in tools this one call may use (e.g. "WebSearch" for the
// company lookup). Empty for every other call.
function launchArgs(promptPath, userMessage, tools = "") {
  const args = ["-p", "--dangerously-skip-permissions", "--output-format", "json"];
  if (LEAN) {
    args.push("--tools", tools || "", "--strict-mcp-config", "--disable-slash-commands", "--setting-sources", "user", "--no-session-persistence");
    if (promptPath) args.push("--system-prompt-file", promptPath);
  } else if (promptPath) {
    args.push("--append-system-prompt-file", promptPath);
  }
  args.push(userMessage);
  return args;
}

// The json envelope → { text, usage, isError }. Anything unexpected is
// treated as plain text, so an older CLI still works.
function readEnvelope(stdout) {
  try {
    const j = JSON.parse(stdout);
    if (j && typeof j === "object" && typeof j.result === "string") {
      const u = j.usage || {};
      const n = (v) => (typeof v === "number" ? v : 0);
      const usage = {
        input: n(u.input_tokens) + n(u.cache_creation_input_tokens) + n(u.cache_read_input_tokens),
        cacheRead: n(u.cache_read_input_tokens),
        output: n(u.output_tokens),
      };
      return { text: j.result, usage, isError: !!j.is_error };
    }
  } catch { /* not an envelope */ }
  return { text: stdout, usage: null, isError: false };
}

function runClaude({ promptPath, userMessage, expectJson, timeoutMs, io, tools }) {
  // Pass `tools` through: without it the web lookup ran with no WebSearch,
  // said "I'll research…" and stopped, so no JSON came back.
  const args = launchArgs(promptPath, userMessage, tools);

  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    let timer = null;

    let child;
    try {
      child = spawn(CLAUDE_BIN, args, { stdio: ["ignore", "pipe", "pipe"] });
    } catch (e) {
      return reject(new ClaudeUnavailable(`failed to spawn ${CLAUDE_BIN}: ${e.message}`));
    }

    child.on("error", (e) => {
      if (e.code === "ENOENT") return reject(new ClaudeUnavailable(`${CLAUDE_BIN} not found on PATH`));
      reject(new ClaudeFailure(e.message, stderr));
    });

    child.stdout.on("data", (b) => (stdout += b));
    child.stderr.on("data", (b) => (stderr += b));

    timer = setTimeout(() => {
      io.stdout = stdout; io.stderr = stderr;
      try { child.kill("SIGKILL"); } catch {}
      reject(new ClaudeFailure(`claude timed out after ${timeoutMs}ms`, stderr));
    }, timeoutMs);

    child.on("close", (code) => {
      clearTimeout(timer);
      const env = readEnvelope(stdout);
      stdout = env.text;
      io.stdout = stdout; io.stderr = stderr; io.usage = env.usage;
      if (code !== 0 || env.isError) {
        // The CLI puts the reason (usage limit reached, not signed in…) in its
        // answer text, so carry it into the message the user sees.
        const why = String(stdout || stderr || "").trim().replace(/\s+/g, " ").slice(0, 220);
        return reject(new ClaudeFailure(code !== 0 ? `claude exited ${code}${why ? `: ${why}` : ""}` : `claude reported an error: ${why}`, stderr || stdout));
      }
      if (!expectJson) return resolve(stdout);

      const m = stdout.match(/<<<JSON>>>([\s\S]*?)<<<\/JSON>>>/);
      const candidate = m ? m[1].trim() : firstJsonObject(stdout);
      if (!candidate) return reject(new ClaudeJsonParseError("no JSON sentinels found in claude output", stdout));
      try {
        resolve(parseLenient(candidate));
      } catch (e) {
        reject(new ClaudeJsonParseError(`JSON.parse failed: ${e.message}`, candidate));
      }
    });
  });
}

// JSON.parse, and on failure one repair pass for the slips a model makes in
// long output: a bare word where a value goes (seen: `"claimable":
// partial_false_placeholder`) and trailing commas.
// Bare words become strings, so a boolean field reads them as not-true.
export function parseLenient(text) {
  try { return JSON.parse(text); }
  catch (first) {
    try { return JSON.parse(repairJson(text)); }
    catch { throw first; }
  }
}

export function repairJson(text) {
  let out = "";
  let inStr = false, esc = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; out += ch; continue; }
    // Trailing comma before } or ]
    if (ch === ",") {
      const rest = text.slice(i + 1).match(/^\s*([}\]])/);
      if (rest) continue;
      out += ch; continue;
    }
    // A bare word in value position
    if (/[A-Za-z_]/.test(ch)) {
      const word = text.slice(i).match(/^[A-Za-z_][\w.-]*/)[0];
      const prev = out.replace(/\s+$/, "").slice(-1);
      if (!["true", "false", "null"].includes(word) && [":", "[", ","].includes(prev)) {
        out += JSON.stringify(word);
        i += word.length - 1;
        continue;
      }
      out += word; i += word.length - 1; continue;
    }
    out += ch;
  }
  return out;
}

// Best-effort fallback if the model forgot the sentinels.
function firstJsonObject(text) {
  const start = text.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (ch === "\\") { esc = true; continue; }
      if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === "{") depth++;
    else if (ch === "}") { depth--; if (depth === 0) return text.slice(start, i + 1); }
  }
  return null;
}

// Prompt includes: a line that is exactly `{{include: other.md}}` is replaced
// by that file (resolved next to the prompt; one level, no nesting). Lets two
// prompts share one rules file (e.g. cv-summary-rules.md). The CLI takes a
// single prompt file, so an expanded copy is written to the OS temp dir,
// keyed by content hash. Prompts without includes are passed through as-is.
const INCLUDE_RE = /^\{\{include:\s*([\w.-]+\.md)\s*\}\}\s*$/gm;
export function resolvePromptFile(file) {
  const src = readFileSync(file, "utf8");
  if (!INCLUDE_RE.test(src)) return file;
  INCLUDE_RE.lastIndex = 0;
  const expanded = src.replace(INCLUDE_RE, (_, name) => readFileSync(path.join(path.dirname(file), name), "utf8").trim());
  const hash = createHash("sha1").update(expanded).digest("hex").slice(0, 12);
  const dir = path.join(os.tmpdir(), "customprofile-prompts");
  const out = path.join(dir, `${path.basename(file, ".md")}-${hash}.md`);
  if (!existsSync(out)) { mkdirSync(dir, { recursive: true }); writeFileSync(out, expanded); }
  return out;
}
