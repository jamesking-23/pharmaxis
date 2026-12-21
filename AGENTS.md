# AGENTS.md — PharmAxis

Instructions for any AI coding assistant (Cursor, Codex, Copilot, Gemini, Claude Code, ChatGPT with repo access).

## Start here
1. Read `PROJECT_HANDOFF.md` first: current state, architecture, known issues, next steps and the full session history.
2. Then follow `CLAUDE.md`: its project rules apply to every assistant, not only Claude. Read `docs/ARCHITECTURE.md`, `docs/DATABASE-DESIGN.md` and `docs/BUSINESS-RULES.md` before changing a module.

## Rules that must never be broken
- The database is the authority: business operations are `SECURITY DEFINER` RPCs with `app.require_permission`; never move logic or permission checks into the UI only.
- Ledgers (`stock_movements`, `journal_entries/lines`, `payments`, `refunds`, `audit_events`, `dispensing_records`) are append-only; completed sales are never edited.
- Never `select("*")` on `batches`, `stock_movements` or `products` (cost columns are hidden).
- Schema changes go in a new file in `supabase/migrations/`; never edit an applied migration, never reset or drop production data.
- Never commit secrets or `.env*` files; never put privileged Supabase keys in frontend code.
- Production migrations and deploys need the project owner's explicit approval. Stay on free plans.

# Universal AI Handoff & Session Log

Maintain `PROJECT_HANDOFF.md` in the root of this repository as a live, AI-agnostic source of truth for any AI assistant.

## When to update `PROJECT_HANDOFF.md`
1. Automatically after completing any feature, bug fix, schema/API change, or architectural decision.
2. Immediately whenever the user says **"checkpoint"**, **"sync"**, or **"log this"**.
3. Before ending a session or whenever the conversation gets long.

## How to update `PROJECT_HANDOFF.md`
- **Update Section 1 (`Current State`)** in place so it always reflects the latest architecture, working features, known issues, and next steps.
- **Append to Section 2 (`Chronological Session Log`)** with a new dated entry (`### YYYY-MM-DD - [Topic]`) covering Goal, Changes Made, and Decisions & Gotchas. Never overwrite past log entries.
- **Security & Density Rules:** Never write API keys, tokens, passwords, or `.env` secrets into `PROJECT_HANDOFF.md`. Keep entries concise, technical, and high-signal so any AI can read the entire file quickly without wasting context tokens.
