/* Instruction File Linter & Token-Tax Audit — ctaio.dev field tool
 * Deterministic, zero-dependency, client-side static analysis.
 */

const PRESETS = {
  bloated: {
    format: "CLAUDE.md",
    content: `# Project Instructions

You are a senior full-stack software engineer with 15+ years of experience. Always write clean, modular, maintainable, and production-ready code. Follow best practices at all times and ensure high quality across the entire codebase.

CRITICAL: ALWAYS think step by step before writing code. NEVER make mistakes. Be concise and helpful. Always handle edge cases gracefully and add proper error handling everywhere.

## Overview
Our platform is an innovative modern web application built to empower teams to ship faster using cutting-edge cloud-native technologies and intuitive workflows.

## Project Structure
\`\`\`
src/
├── app/
│   ├── layout.tsx
│   ├── page.tsx
│   ├── dashboard/
│   │   ├── page.tsx
│   │   └── settings/
│   │       └── page.tsx
│   └── api/
│       ├── users/route.ts
│       ├── billing/route.ts
│       └── webhooks/route.ts
├── components/
│   ├── Header.tsx
│   ├── Footer.tsx
│   ├── Modal.tsx
│   └── Button.tsx
├── lib/
│   ├── db.ts
│   ├── auth.ts
│   └── utils.ts
└── tests/
\`\`\`

## Coding Style
- Write clean, readable code
- Follow SOLID principles and DRY best practices
- Keep functions small and well-documented
- Use TypeScript properly with strict types
- Refactor broadly whenever you see messy code
- Make sure everything is tested thoroughly before finishing
- Always ask for confirmation before making any change
- Never ask clarifying questions; just execute autonomously
`
  },
  lean: {
    format: "CLAUDE.md",
    content: `# Acme Billing API

TypeScript + Express + Postgres (Drizzle). Node 22.

## Commands
- Install: \`pnpm install\`
- Typecheck: \`pnpm tsc --noEmit\`
- Unit tests (single file): \`pnpm vitest run path/to/file.test.ts\`
- Lint: \`pnpm eslint .\`

## Boundaries — do not touch
- \`src/db/migrations/\`: never edit existing migrations; generate new ones via \`pnpm db:generate\`.
- \`src/webhooks/stripe.ts\`: preserve raw-body signature verification and idempotency key checks.
- Never commit \`.env*\`, API keys, or fixture dumps with real emails.

## Repo conventions
- Return typed \`Result<T, AppError>\` from service functions; map HTTP codes only in \`src/routes/\`.
- Keep diffs minimal and scoped to the requested change.

## Done when
Before reporting completion, run \`pnpm tsc --noEmit\` and the relevant \`vitest\` file, and confirm \`git diff --stat\` shows only intended files.
`
  },
  monorepo: {
    format: "AGENTS.md",
    content: `# Workspace Agent Guide

Follow best practices and write clean code. Always ensure high quality.

## Packages
- \`apps/web\`: Next.js 15 app router
- \`apps/api\`: FastAPI service
- \`packages/ui\`: shared React components

## Commands
- Web checks: \`pnpm --filter web test && pnpm --filter web typecheck\`
- API tests: \`uv run pytest apps/api/tests\`

## Safety notes
- Do not modify \`infra/terraform/prod/\` without an explicit ticket link.
- Example fallback token left during debugging: \`sk-ant-api03-REDACTED1234567890ABCDEFGHIJ\`
- Before finishing, paste the exact command output for tests you ran.
`
  }
};

const FORMAT_HINTS = {
  "CLAUDE.md": "Tip: Keep root CLAUDE.md under ~200 lines / 500 tokens. Put subsystem details in nested CLAUDE.md files.",
  "AGENTS.md": "Tip: AGENTS.md is shared across Codex/Claude/other agents — avoid tool-specific slash commands here.",
  ".cursorrules": "Tip: Legacy single .cursorrules files bloat quickly; split scoped globs into .cursor/rules/*.mdc.",
  "CONVENTIONS.md": "Tip: Aider re-sends CONVENTIONS.md in full when loaded with --read. Keep every line verifiable."
};

const VAGUE_PATTERNS = [
  { re: /\byou are a (?:senior|world[- ]class|expert|10x)\b/i, label: "persona fluff" },
  { re: /\bwrite clean(?:,|\s+and)?\s*(?:modular|readable|maintainable)?\s*code\b/i, label: "generic quality filler" },
  { re: /\bfollow best practices\b/i, label: "unverifiable advice" },
  { re: /\bensure high quality\b/i, label: "unverifiable advice" },
  { re: /\bthink step by step\b/i, label: "outdated chain-of-thought nudge" },
  { re: /\bnever make mistakes\b/i, label: "impossible directive" },
  { re: /\bbe concise and helpful\b/i, label: "generic tone filler" },
  { re: /\bproduction[- ]ready code\b/i, label: "unverifiable advice" },
  { re: /\bhandle edge cases gracefully\b/i, label: "vague instruction" },
  { re: /\bproper error handling\b/i, label: "vague instruction" },
  { re: /\bsolid principles\b|\bdry best practices\b/i, label: "textbook filler" },
  { re: /\bcutting[- ]edge\b|\bempower teams\b|\binnovative modern\b/i, label: "marketing copy" },
  { re: /\bmake sure everything is tested thoroughly\b/i, label: "no exact test command" }
];

// Require realistic CLI invocation context so English words ("make sure") and directory paths (`infra/terraform/prod/`) never false-positive.
const COMMAND_RE = /(`(?![^`]*\/`)(?:[^`]*\b(?:npm|pnpm|yarn|bun|npx|uv|pytest|python3?|pip|cargo|go|make|gradle|mvn|rspec|bundle|vitest|jest|playwright|cypress|eslint|prettier|ruff|mypy|tsc|docker|terraform|drizzle-kit|prisma|git)\s+[^`]+)`|\b(?:npm|pnpm|yarn|bun)\s+(?:run|test|install|exec|dlx|build|lint|typecheck|--filter)\b|\b(?:npx|uv\s+run|bundle\s+exec|docker\s+compose|go\s+(?:test|build|vet|run)|cargo\s+(?:test|build|check|clippy)|make\s+(?:test|build|lint|check|dev|all|deploy)|git\s+(?:diff|status|log|check)|pytest\s+\S+|python3?\s+-m\s+\S+|tsc\s+--noEmit|ruff\s+(?:check|format)|mypy\s+\S+|eslint\s+\S+|vitest\s+run|jest\s+\S+|playwright\s+test))/i;
const BOUNDARY_RE = /\b(do not|don'?t|never)\b.{0,50}\b(touch|edit|modify|change|commit|delete|push|drop|run|alter|overwrite|expose|log)\b|boundaries|off[- ]limits|frozen|readonly|read-only/i;
const EXIT_RE = /\b(done when|before (?:finishing|reporting|claiming|opening|submitting|marking)|exit criteria|verification|verify that|confirm .*diff|run .*before|paste the exact command output|definition of done)\b/i;
const TREE_RE = /[├└│]──/;
const SECRET_PATTERNS = [
  { re: /\bsk-[a-zA-Z0-9_-]{20,}\b/, label: "OpenAI / Anthropic-style key" },
  { re: /\bAKIA[0-9A-Z]{16}\b/, label: "AWS access key ID" },
  { re: /\bghp_[a-zA-Z0-9]{20,}\b/, label: "GitHub personal access token" },
  { re: /\bxox[baprs]-[a-zA-Z0-9-]{10,}\b/, label: "Slack token" },
  { re: /\b(?:api[_-]?key|secret|password|auth[_-]?token)\s*[:=]\s*["']?[A-Za-z0-9_\-./+]{16,}["']?/i, label: "Hardcoded credential assignment" }
];

const CONTRADICTION_PAIRS = [
  {
    a: /\b(keep diffs? minimal|minimal changes?|smallest possible|scoped to the requested)\b/i,
    b: /\b(refactor broadly|refactor aggressively|rewrite surrounding|clean up unrelated)\b/i,
    label: "Minimal diff vs broad refactor"
  },
  {
    a: /\b(always ask (?:for )?confirmation|ask before making any change|confirm before editing)\b/i,
    b: /\b(never ask|do not ask|just execute autonomously|proceed without asking)\b/i,
    label: "Ask confirmation vs never ask"
  }
];

const RING_CIRCUMFERENCE = 2 * Math.PI * 33; // 207.35

const state = {
  format: "CLAUDE.md",
  activeTab: "edit",
  filter: "all",
  lastAudit: null
};

// Elements
const els = {
  fileInput: document.getElementById("fileInput"),
  activeFileName: document.getElementById("activeFileName"),
  editorStats: document.getElementById("editorStats"),
  formatHint: document.getElementById("formatHint"),
  annotatedView: document.getElementById("annotatedView"),
  editView: document.getElementById("editView"),
  trimmedView: document.getElementById("trimmedView"),
  trimmedCode: document.getElementById("trimmedCode"),
  scoreRingFill: document.getElementById("scoreRingFill"),
  scoreValue: document.getElementById("scoreValue"),
  gradeBadge: document.getElementById("gradeBadge"),
  countsText: document.getElementById("countsText"),
  scoreVerdict: document.getElementById("scoreVerdict"),
  findingsList: document.getElementById("findingsList"),
  checksCount: document.getElementById("checksCount"),
  perTurnCost: document.getElementById("perTurnCost"),
  perTurnSub: document.getElementById("perTurnSub"),
  monthlyCost: document.getElementById("monthlyCost"),
  monthlyTokens: document.getElementById("monthlyTokens"),
  savingsCost: document.getElementById("savingsCost"),
  savingsPct: document.getElementById("savingsPct"),
  turnsInput: document.getElementById("turnsInput"),
  sessionsInput: document.getElementById("sessionsInput"),
  seatsInput: document.getElementById("seatsInput"),
  cacheInput: document.getElementById("cacheInput"),
  rateInput: document.getElementById("rateInput"),
  cacheMultInput: document.getElementById("cacheMultInput"),
  turnsVal: document.getElementById("turnsVal"),
  sessionsVal: document.getElementById("sessionsVal"),
  seatsVal: document.getElementById("seatsVal"),
  cacheVal: document.getElementById("cacheVal"),
  toast: document.getElementById("toast"),
  themeToggle: document.getElementById("themeToggle"),
  themeIcon: document.getElementById("themeIcon")
};

function estimateTokens(text) {
  if (!text.trim()) return 0;
  return Math.ceil(text.length / 4);
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => els.toast.classList.remove("show"), 2000);
}

function runAudit(rawText, format) {
  const lines = rawText.split(/\r?\n/);
  const trimmed = rawText.trim();
  const tokens = estimateTokens(rawText);
  const words = trimmed ? trimmed.split(/\s+/).length : 0;

  const lineFlags = new Map(); // lineNum (1-indexed) -> { sev, label }
  const flagLine = (num, sev, label) => {
    const existing = lineFlags.get(num);
    if (!existing || sev === "fail" || (existing.sev === "pass" && sev === "warn")) {
      lineFlags.set(num, { sev, label });
    }
  };

  if (!trimmed) {
    return {
      empty: true,
      tokens: 0,
      words: 0,
      lineCount: 0,
      score: 0,
      grade: "Empty",
      gradeClass: "",
      verdict: "Paste an instruction file or click a preset above to run deterministic checks.",
      findings: [],
      lineFlags,
      trimmedDraft: ""
    };
  }

  const findings = [];

  // 1. Token budget (18 pts)
  let budgetStatus = "pass", budgetPts = 18;
  let budgetDetail = `~${tokens} tokens (${lines.length} lines). Lean enough to stay in context every turn without crowding task code.`;
  if (tokens > 1000 || lines.length > 250) {
    budgetStatus = "fail"; budgetPts = 2;
    budgetDetail = `~${tokens} tokens (${lines.length} lines). Heavy per-turn tax — move deep docs out and link only paths.`;
  } else if (tokens > 500 || lines.length > 150) {
    budgetStatus = "warn"; budgetPts = 10;
    budgetDetail = `~${tokens} tokens (${lines.length} lines). Borderline for a root ${format}; consider splitting scoped rules.`;
  }
  findings.push({
    id: "budget",
    title: "Token budget",
    status: budgetStatus,
    pts: budgetPts,
    maxPts: 18,
    detail: budgetDetail,
    lines: []
  });

  // 2. Verifiable commands (18 pts)
  const cmdLines = [];
  lines.forEach((line, idx) => {
    if (COMMAND_RE.test(line)) {
      cmdLines.push(idx + 1);
      flagLine(idx + 1, "pass", "verifiable cmd");
    }
  });
  let cmdStatus = "pass", cmdPts = 18;
  let cmdDetail = `Found ${cmdLines.length} line(s) with concrete runnable commands. Agents can self-verify instead of guessing.`;
  if (cmdLines.length === 0) {
    cmdStatus = "fail"; cmdPts = 0;
    cmdDetail = `No concrete build, test, lint, or typecheck commands found. Add exact commands (e.g. \`pnpm vitest run path\`).`;
  } else if (cmdLines.length === 1) {
    cmdStatus = "warn"; cmdPts = 11;
    cmdDetail = `Only 1 command line found. Consider adding separate fast-test, lint, and typecheck commands.`;
  }
  findings.push({
    id: "commands",
    title: "Runnable verification commands",
    status: cmdStatus,
    pts: cmdPts,
    maxPts: 18,
    detail: cmdDetail,
    lines: cmdLines.slice(0, 6)
  });

  // 3. Vague filler scan (16 pts)
  const fillerLines = [];
  const fillerLabels = new Set();
  lines.forEach((line, idx) => {
    for (const { re, label } of VAGUE_PATTERNS) {
      if (re.test(line)) {
        fillerLines.push(idx + 1);
        fillerLabels.add(label);
        flagLine(idx + 1, "warn", label);
        break;
      }
    }
  });
  let fillerStatus = "pass", fillerPts = 16;
  let fillerDetail = "Zero vague filler phrases detected. High signal-to-token ratio.";
  if (fillerLines.length >= 4) {
    fillerStatus = "fail"; fillerPts = 2;
    fillerDetail = `${fillerLines.length} filler lines (${Array.from(fillerLabels).slice(0, 3).join(", ")}). These burn tokens without changing behavior.`;
  } else if (fillerLines.length > 0) {
    fillerStatus = "warn"; fillerPts = Math.max(6, 16 - fillerLines.length * 4);
    fillerDetail = `${fillerLines.length} filler line(s) (${Array.from(fillerLabels).join(", ")}). Cut or replace with checkable rules.`;
  }
  findings.push({
    id: "filler",
    title: "Vague filler phrases",
    status: fillerStatus,
    pts: fillerPts,
    maxPts: 16,
    detail: fillerDetail,
    lines: fillerLines.slice(0, 8)
  });

  // 4. Negative constraints / boundaries (12 pts)
  const boundaryLines = [];
  lines.forEach((line, idx) => {
    if (BOUNDARY_RE.test(line)) {
      boundaryLines.push(idx + 1);
      if (!lineFlags.has(idx + 1)) flagLine(idx + 1, "pass", "boundary");
    }
  });
  const boundaryOk = boundaryLines.length > 0;
  findings.push({
    id: "boundaries",
    title: "Explicit do-not-touch boundaries",
    status: boundaryOk ? "pass" : "warn",
    pts: boundaryOk ? 12 : 3,
    maxPts: 12,
    detail: boundaryOk
      ? `Found ${boundaryLines.length} explicit boundary line(s) preventing risky edits.`
      : "No explicit off-limits files or actions (migrations, prod infra, generated files, secrets).",
    lines: boundaryLines.slice(0, 6)
  });

  // 5. Exit / stop condition (12 pts) — exclude lines flagged as vague filler
  const fillerSet = new Set(fillerLines);
  const exitLines = [];
  lines.forEach((line, idx) => {
    if (!fillerSet.has(idx + 1) && EXIT_RE.test(line)) {
      exitLines.push(idx + 1);
      if (!lineFlags.has(idx + 1)) flagLine(idx + 1, "pass", "exit criteria");
    }
  });
  const exitOk = exitLines.length > 0;
  findings.push({
    id: "exit",
    title: "Completion / stop condition",
    status: exitOk ? "pass" : "fail",
    pts: exitOk ? 12 : 0,
    maxPts: 12,
    detail: exitOk
      ? "Clearly tells the agent what must pass before reporting completion."
      : "Missing a 'Done when' check. Without exit criteria, agents stop early or claim success unverified.",
    lines: exitLines.slice(0, 4)
  });

  // 6. Directory tree / stale-map bloat (8 pts)
  const treeLines = [];
  lines.forEach((line, idx) => {
    if (TREE_RE.test(line)) {
      treeLines.push(idx + 1);
      flagLine(idx + 1, "warn", "dir tree bloat");
    }
  });
  let treeStatus = "pass", treePts = 8;
  let treeDetail = "No pasted ASCII directory tree. Agents can list files on demand without stale maps.";
  if (treeLines.length >= 6) {
    treeStatus = "fail"; treePts = 0;
    treeDetail = `${treeLines.length} ASCII tree lines detected. Directory dumps rot fast and waste tokens every turn — list only key entry points.`;
  } else if (treeLines.length > 0) {
    treeStatus = "warn"; treePts = 4;
    treeDetail = `${treeLines.length} directory tree line(s). Keep only non-obvious paths; skip full file listings.`;
  }
  findings.push({
    id: "tree",
    title: "Stale directory-tree bloat",
    status: treeStatus,
    pts: treePts,
    maxPts: 8,
    detail: treeDetail,
    lines: treeLines.slice(0, 6)
  });

  // 7. Scannability & shouting (6 pts)
  const shoutLines = [];
  const capsWords = rawText.match(/\b(ALWAYS|NEVER|CRITICAL|MUST|IMPORTANT|WARNING)\b/g) || [];
  lines.forEach((line, idx) => {
    if ((line.match(/\b(ALWAYS|NEVER|CRITICAL|MUST)\b/g) || []).length >= 2) {
      shoutLines.push(idx + 1);
      flagLine(idx + 1, "warn", "ALL-CAPS dilution");
    }
  });
  const longParas = [];
  let paraLen = 0;
  let inFence = false;
  lines.forEach((line, idx) => {
    const t = line.trim();
    if (/^```/.test(t)) {
      inFence = !inFence;
      paraLen = 0;
      return;
    }
    if (inFence || !t || /^[-*#>`]/.test(t) || TREE_RE.test(line)) {
      paraLen = 0;
    } else {
      paraLen++;
      if (paraLen === 5) {
        longParas.push(idx + 1);
        flagLine(idx + 1, "warn", "wall of text");
      }
    }
  });
  let scanStatus = "pass", scanPts = 6;
  let scanDetail = "Short, scannable bullets with restrained emphasis.";
  if (capsWords.length >= 6 || shoutLines.length > 0 || longParas.length > 0) {
    scanStatus = "warn"; scanPts = 2;
    scanDetail = `${capsWords.length} ALL-CAPS emphasis token(s), ${shoutLines.length} shouting line(s), and ${longParas.length} long paragraph(s). Over-shouting dilutes real guardrails.`;
  }
  findings.push({
    id: "scan",
    title: "Scannability & emphasis hygiene",
    status: scanStatus,
    pts: scanPts,
    maxPts: 6,
    detail: scanDetail,
    lines: scanStatus === "pass" ? [] : [...shoutLines, ...longParas].slice(0, 6)
  });

  // 8. Contradictions (5 pts)
  const conflictHits = [];
  const conflictLines = [];
  for (const pair of CONTRADICTION_PAIRS) {
    const lineA = lines.findIndex((l) => pair.a.test(l));
    const lineB = lines.findIndex((l) => pair.b.test(l));
    if (lineA !== -1 && lineB !== -1) {
      conflictHits.push(pair.label);
      conflictLines.push(lineA + 1, lineB + 1);
      flagLine(lineA + 1, "fail", "contradiction");
      flagLine(lineB + 1, "fail", "contradiction");
    }
  }
  findings.push({
    id: "conflicts",
    title: "Conflicting directives",
    status: conflictHits.length ? "fail" : "pass",
    pts: conflictHits.length ? 0 : 5,
    maxPts: 5,
    detail: conflictHits.length
      ? `Contradiction(s) detected: ${conflictHits.join("; ")}. Pick one rule so the agent stops oscillating.`
      : "No contradictory rules matched our heuristics.",
    lines: conflictLines
  });

  // 9. Secret leakage scan (5 pts + hard penalty)
  const secretLines = [];
  const secretLabels = new Set();
  lines.forEach((line, idx) => {
    for (const { re, label } of SECRET_PATTERNS) {
      if (re.test(line)) {
        secretLines.push(idx + 1);
        secretLabels.add(label);
        flagLine(idx + 1, "fail", "SECRET LEAK");
        break;
      }
    }
  });
  findings.push({
    id: "secrets",
    title: "Secret / credential hygiene",
    status: secretLines.length ? "fail" : "pass",
    pts: secretLines.length ? 0 : 5,
    maxPts: 5,
    detail: secretLines.length
      ? `Possible secret detected (${Array.from(secretLabels).join(", ")}). Remove, rotate it, and reference env var names only.`
      : "No API key or hardcoded secret patterns detected.",
    lines: secretLines
  });

  let score = findings.reduce((acc, f) => acc + f.pts, 0);
  if (secretLines.length > 0) score = Math.min(score, 55); // cap score if secret leaked

  let grade = "Needs rework", gradeClass = "fail";
  let verdict = "High token tax or missing verification loops. Strip filler and add exact commands first.";
  if (secretLines.length > 0) {
    grade = "Security risk"; gradeClass = "fail";
    verdict = "Hardcoded credential pattern found — remove and rotate before anything else.";
  } else if (score >= 85) {
    grade = "Sharp"; gradeClass = "pass";
    verdict = "Lean, verifiable, and well-scoped. Worth checking into the repo root.";
  } else if (score >= 65) {
    grade = "Workable"; gradeClass = "warn";
    verdict = "Solid base with a few low-signal lines or missing guardrails to tighten.";
  }

  const trimmedDraft = buildTrimmedDraft(lines, fillerLines, treeLines, secretLines, format, exitOk, boundaryOk, cmdLines.length > 0);

  return {
    empty: false,
    tokens,
    words,
    lineCount: lines.length,
    score,
    grade,
    gradeClass,
    verdict,
    findings,
    lineFlags,
    trimmedDraft
  };
}

function copyText(text, successMsg) {
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(
      () => showToast(successMsg),
      () => fallbackCopy(text, successMsg)
    );
  } else {
    fallbackCopy(text, successMsg);
  }
}

function fallbackCopy(text, successMsg) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand("copy");
    showToast(successMsg);
  } catch {
    showToast("Copy blocked — select text manually");
  }
  document.body.removeChild(ta);
}

function buildTrimmedDraft(lines, fillerLines, treeLines, secretLines, format, hasExit, hasBoundary, hasCmd) {
  const dropSet = new Set([...fillerLines, ...treeLines]);
  const secretSet = new Set(secretLines);

  // Also drop fenced code blocks that are mostly ASCII directory trees (plus their root line like "src/")
  let fenceStart = -1;
  lines.forEach((line, idx) => {
    if (/^\s*```/.test(line)) {
      if (fenceStart === -1) {
        fenceStart = idx;
      } else {
        const inner = lines.slice(fenceStart + 1, idx);
        const treeHits = inner.filter((l) => TREE_RE.test(l)).length;
        if (inner.length > 0 && treeHits / inner.length >= 0.5) {
          for (let i = fenceStart; i <= idx; i++) dropSet.add(i + 1);
          // Drop orphan "## Project Structure" heading directly above
          if (fenceStart > 0 && /^#{1,3}\s+project structure\b/i.test(lines[fenceStart - 1].trim())) {
            dropSet.add(fenceStart);
          }
        }
        fenceStart = -1;
      }
    }
  });

  const kept = [];
  lines.forEach((line, idx) => {
    const ln = idx + 1;
    if (secretSet.has(ln)) {
      kept.push(`# [REMOVED potential secret on line ${ln} — use env var name only]`);
      return;
    }
    if (dropSet.has(ln)) return;
    kept.push(line);
  });

  // Collapse 3+ blank lines and strip orphan headings left empty by dropping filler/tree blocks
  const cleanedLines = kept.join("\n").replace(/\n{3,}/g, "\n\n").split("\n");
  const finalLines = [];
  for (let i = 0; i < cleanedLines.length; i++) {
    const cur = cleanedLines[i];
    if (/^#{2,6}\s+/.test(cur.trim())) {
      let j = i + 1;
      while (j < cleanedLines.length && !cleanedLines[j].trim()) j++;
      if (j === cleanedLines.length || /^#{1,6}\s+/.test(cleanedLines[j].trim())) {
        continue; // drop orphan empty section heading
      }
    }
    finalLines.push(cur);
  }
  let out = finalLines.join("\n").replace(/\n{3,}/g, "\n\n").trim();

  const additions = [];
  if (!hasCmd) {
    additions.push(`## Commands\n- Test (single file): \`<replace with fast test cmd>\`\n- Typecheck: \`<replace with tsc/mypy cmd>\`\n- Lint: \`<replace with lint cmd>\``);
  }
  if (!hasBoundary) {
    additions.push(`## Boundaries — do not touch\n- \`<migrations / prod infra / generated files>\`: do not edit without explicit request.\n- Never commit \`.env*\`, API keys, or real user data.`);
  }
  if (!hasExit) {
    additions.push(`## Done when\nRun the relevant test/typecheck command above and verify \`git diff --stat\` only includes intended files before claiming completion.`);
  }
  if (additions.length) {
    out += (out ? "\n\n" : "") + additions.join("\n\n");
  }

  return out || `# ${format}\n\n# Add stack, exact test commands, boundaries, and 'Done when' criteria.`;
}

function renderAnnotated(rawText, lineFlags) {
  if (!rawText.trim()) {
    els.annotatedView.innerHTML = `<div class="finding-empty" style="margin:16px">Nothing to annotate yet. Paste a file or load a preset.</div>`;
    return;
  }
  const lines = rawText.split(/\r?\n/);
  const html = lines.map((line, idx) => {
    const ln = idx + 1;
    const flag = lineFlags.get(ln);
    const cls = flag ? `ann-line flagged-${flag.sev}` : "ann-line";
    const tag = flag ? `<span class="ann-tag ${flag.sev}">${escapeHtml(flag.label)}</span>` : "";
    return `<div class="${cls}" id="ann-line-${ln}"><span class="ann-num">${ln}</span><span class="ann-text">${escapeHtml(line || " ")}${tag}</span></div>`;
  }).join("");
  els.annotatedView.innerHTML = html;
}

function updateTax() {
  const turns = Number(els.turnsInput.value);
  const sessions = Number(els.sessionsInput.value);
  const seats = Number(els.seatsInput.value);
  const cacheHit = Number(els.cacheInput.value) / 100;
  const rate = Math.max(0, Number(els.rateInput.value) || 0);
  const cacheMult = Math.min(1, Math.max(0, Number(els.cacheMultInput.value) || 0));

  els.turnsVal.textContent = String(turns);
  els.sessionsVal.textContent = String(sessions);
  els.seatsVal.textContent = String(seats);
  els.cacheVal.textContent = `${Math.round(cacheHit * 100)}%`;

  const tokens = state.lastAudit ? state.lastAudit.tokens : 0;
  const effectiveRate = rate * (cacheHit * cacheMult + (1 - cacheHit));
  const monthlyTurns = turns * sessions * seats * 22;
  const rawMonthlyTokens = tokens * monthlyTurns;
  const perTurn = (tokens / 1e6) * effectiveRate;
  const monthly = (rawMonthlyTokens / 1e6) * effectiveRate;

  const leanTokens = 200;
  const leanMonthly = ((leanTokens * monthlyTurns) / 1e6) * effectiveRate;
  const savings = Math.max(0, monthly - leanMonthly);

  els.perTurnCost.textContent = `$${perTurn.toFixed(perTurn < 0.01 ? 4 : 3)}`;
  els.perTurnSub.textContent = `~${tokens} tok × $${effectiveRate.toFixed(2)}/M eff.`;
  els.monthlyCost.textContent = `$${monthly.toFixed(2)}`;
  els.monthlyTokens.textContent = `${(rawMonthlyTokens / 1e6).toFixed(2)}M raw tok/mo`;
  els.savingsCost.textContent = `$${savings.toFixed(2)}`;
  els.savingsPct.textContent = tokens > leanTokens && monthly > 0
    ? `${Math.round((savings / monthly) * 100)}% avoidable bloat`
    : "At or below 200 tok";
}

function renderAudit() {
  const raw = els.fileInput.value;
  const audit = runAudit(raw, state.format);
  state.lastAudit = audit;

  els.activeFileName.textContent = state.format;
  els.formatHint.textContent = FORMAT_HINTS[state.format];
  els.editorStats.textContent = `${audit.lineCount} lines · ${audit.words} words · ~${audit.tokens} tok`;

  // Score ring
  const offset = RING_CIRCUMFERENCE * (1 - audit.score / 100);
  els.scoreRingFill.style.strokeDashoffset = String(offset);
  els.scoreValue.textContent = String(audit.score);

  const ringColor = audit.gradeClass === "pass"
    ? "var(--pass)"
    : audit.gradeClass === "warn"
      ? "var(--warn)"
      : audit.gradeClass === "fail"
        ? "var(--fail)"
        : "var(--border-strong)";
  els.scoreRingFill.style.stroke = ringColor;

  els.gradeBadge.textContent = audit.grade;
  els.gradeBadge.className = `grade-badge ${audit.gradeClass}`;
  els.scoreVerdict.textContent = audit.verdict;

  if (audit.empty) {
    els.countsText.textContent = "Paste a file or load an example";
    els.findingsList.innerHTML = `<li class="finding-empty">9 deterministic checks will run live as you type.</li>`;
    els.checksCount.textContent = "0";
  } else {
    const passCount = audit.findings.filter((f) => f.status === "pass").length;
    const warnCount = audit.findings.filter((f) => f.status === "warn").length;
    const failCount = audit.findings.filter((f) => f.status === "fail").length;
    els.countsText.textContent = `${passCount} pass · ${warnCount} warn · ${failCount} fail`;

    const visible = audit.findings.filter((f) => {
      if (state.filter === "fail") return f.status !== "pass";
      if (state.filter === "pass") return f.status === "pass";
      return true;
    });
    els.checksCount.textContent = String(visible.length);

    if (!visible.length) {
      els.findingsList.innerHTML = `<li class="finding-empty">No checks in this filter.</li>`;
    } else {
      els.findingsList.innerHTML = visible.map((f) => {
        const lineLinks = f.lines.length
          ? `<div class="line-links">${f.lines.map((ln) => `<button type="button" class="line-jump" data-line="${ln}">L${ln}</button>`).join("")}</div>`
          : "";
        return `
          <li class="finding ${f.status}">
            <div class="finding-top">
              <span class="finding-title">
                <span class="status-dot ${f.status}">${f.status}</span>
                ${escapeHtml(f.title)}
              </span>
              <span class="finding-pts">${f.pts}/${f.maxPts}</span>
            </div>
            <p class="finding-detail">${escapeHtml(f.detail)}</p>
            ${lineLinks}
          </li>
        `;
      }).join("");
    }
  }

  renderAnnotated(raw, audit.lineFlags);
  els.trimmedCode.textContent = audit.trimmedDraft;
  updateTax();
}

function setTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  els.editView.classList.toggle("hidden", tabName !== "edit");
  els.annotatedView.classList.toggle("hidden", tabName !== "annotated");
  els.trimmedView.classList.toggle("hidden", tabName !== "trimmed");
}

function jumpToLine(lineNum) {
  setTab("annotated");
  const target = document.getElementById(`ann-line-${lineNum}`);
  if (target) {
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.classList.remove("flash");
    void target.offsetWidth;
    target.classList.add("flash");
    setTimeout(() => target.classList.remove("flash"), 1400);
  }
}

function buildMarkdownReport() {
  const a = state.lastAudit;
  if (!a || a.empty) return "";
  const lines = [
    `## ${state.format} Audit — ${a.score}/100 (${a.grade})`,
    `~${a.tokens} tokens · ${a.lineCount} lines · monthly carry cost: ${els.monthlyCost.textContent} (savings vs 200-tok lean: ${els.savingsCost.textContent})`,
    "",
    ...a.findings.map((f) => `- **[${f.status.toUpperCase()}] ${f.title}** (${f.pts}/${f.maxPts}): ${f.detail}${f.lines.length ? ` (lines: ${f.lines.join(", ")})` : ""}`),
    "",
    `_Generated locally via ctaio.dev Instruction File Linter (chars/4 heuristic, deterministic rules)._`
  ];
  return lines.join("\n");
}

function loadPreset(key) {
  const preset = PRESETS[key];
  if (!preset) return;
  state.format = preset.format;
  document.querySelectorAll(".seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.format === state.format);
  });
  document.querySelectorAll(".pill-btn[data-preset]").forEach((b) => {
    b.classList.toggle("active", b.dataset.preset === key);
  });
  els.fileInput.value = preset.content;
  setTab("edit");
  renderAudit();
}

function saveShareHash() {
  const params = new URLSearchParams();
  params.set("f", state.format);
  params.set("t", els.turnsInput.value);
  params.set("s", els.sessionsInput.value);
  params.set("e", els.seatsInput.value);
  params.set("c", els.cacheInput.value);
  params.set("r", els.rateInput.value);
  params.set("m", els.cacheMultInput.value);
  const activePreset = document.querySelector(".pill-btn[data-preset].active");
  if (activePreset) {
    params.set("p", activePreset.dataset.preset);
  }
  const url = `${location.origin}${location.pathname}#${params.toString()}`;
  location.hash = params.toString();
  copyText(
    url,
    activePreset
      ? "Share link copied"
      : "Share link copied (settings only — pasted text stays local)"
  );
}

function restoreFromHash() {
  if (!location.hash || location.hash.length < 2) {
    loadPreset("bloated");
    return;
  }
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.has("t")) els.turnsInput.value = p.get("t");
  if (p.has("s")) els.sessionsInput.value = p.get("s");
  if (p.has("e")) els.seatsInput.value = p.get("e");
  if (p.has("c")) els.cacheInput.value = p.get("c");
  if (p.has("r")) els.rateInput.value = p.get("r");
  if (p.has("m")) els.cacheMultInput.value = p.get("m");
  const presetKey = p.get("p") || "bloated";
  loadPreset(PRESETS[presetKey] ? presetKey : "bloated");
  if (p.has("f") && FORMAT_HINTS[p.get("f")]) {
    state.format = p.get("f");
    document.querySelectorAll(".seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.format === state.format);
    });
    renderAudit();
  }
}

// Event bindings
els.fileInput.addEventListener("input", () => {
  document.querySelectorAll(".pill-btn[data-preset]").forEach((b) => b.classList.remove("active"));
  renderAudit();
});

document.querySelectorAll(".seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.format = btn.dataset.format;
    document.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
    renderAudit();
  });
});

document.querySelectorAll(".pill-btn[data-preset]").forEach((btn) => {
  btn.addEventListener("click", () => loadPreset(btn.dataset.preset));
});

document.getElementById("clearBtn").addEventListener("click", () => {
  document.querySelectorAll(".pill-btn[data-preset]").forEach((b) => b.classList.remove("active"));
  els.fileInput.value = "";
  setTab("edit");
  renderAudit();
});

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => setTab(btn.dataset.tab));
});

document.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.filter = btn.dataset.filter;
    document.querySelectorAll(".filter-btn").forEach((b) => b.classList.toggle("active", b === btn));
    renderAudit();
  });
});

els.findingsList.addEventListener("click", (e) => {
  const jump = e.target.closest(".line-jump");
  if (jump) jumpToLine(Number(jump.dataset.line));
});

[els.turnsInput, els.sessionsInput, els.seatsInput, els.cacheInput, els.rateInput, els.cacheMultInput].forEach((input) => {
  input.addEventListener("input", updateTax);
});

document.getElementById("copyReportBtn").addEventListener("click", () => {
  const report = buildMarkdownReport();
  if (!report) return showToast("Nothing to copy yet");
  copyText(report, "Markdown report copied");
});

document.getElementById("copyTrimmedBtn").addEventListener("click", () => {
  const draft = state.lastAudit?.trimmedDraft || "";
  if (!draft) return showToast("Nothing to copy yet");
  copyText(draft, "Trimmed draft copied");
});

document.getElementById("downloadBtn").addEventListener("click", () => {
  const draft = state.lastAudit?.trimmedDraft || "";
  if (!draft) return showToast("Nothing to download yet");
  const blob = new Blob([draft + "\n"], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = state.format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`Downloaded ${state.format}`);
});

document.getElementById("shareBtn").addEventListener("click", saveShareHash);

els.themeToggle.addEventListener("click", () => {
  const root = document.documentElement;
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  els.themeIcon.textContent = next === "dark" ? "☀" : "☾";
});

// Init
restoreFromHash();
