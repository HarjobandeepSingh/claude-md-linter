# Instruction File Linter & Token-Tax Audit (`ctaio.dev` field tool)

**Live tool:** https://harjobandeepsingh.github.io/claude-md-linter/

A tiny, zero-dependency static utility for practitioners using **Claude Code** (`CLAUDE.md`), **Codex / shared agents** (`AGENTS.md`), **Cursor** (`.cursorrules`), and **Aider** (`CONVENTIONS.md`).

Paste your instruction file to run 9 deterministic checks — no LLM judge, no API keys, nothing leaves the browser:

1. **Token budget** (flags files >500 / >1,000 estimated tokens)
2. **Runnable verification commands** (exact `pytest`, `vitest`, `tsc`, `eslint`, `go test`, `cargo`, etc.)
3. **Vague filler phrases** (persona fluff, "write clean code", "follow best practices")
4. **Explicit do-not-touch boundaries**
5. **Completion / stop condition** ("Done when...")
6. **Stale ASCII directory-tree bloat**
7. **Scannability & ALL-CAPS emphasis hygiene**
8. **Conflicting directives** (e.g., "keep diffs minimal" vs "refactor broadly")
9. **Secret / credential pattern scan** (caps score if a key pattern is present)

Also includes a **prompt-cache-aware monthly token tax calculator** comparing your file against a lean ~200-token baseline, a line-flagged view, a trimmed draft download, and copyable Markdown audit reports.

## Run locally

Open `index.html` directly or serve the directory:

```bash
python3 -m http.server 8000
```

## Known limitations

- Token count uses a fast `chars / 4` heuristic instead of a model-specific BPE tokenizer (~10–15% drift on dense code).
- Pattern checks are deterministic regex heuristics — good for CI consistency and fast PR reviews, not a replacement for human judgement.
