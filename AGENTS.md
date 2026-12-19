# Rules for contributors and AI agents

Read this before changing anything. It applies to humans and AI tools equally.

## Before you do anything
1. Run `git branch --show-current` and `git status`.
2. If you are on `main` or `dev`, STOP. Do not edit files there.
3. Update dev: `git fetch origin && git checkout dev && git pull`.
4. Create your own branch from dev: `git checkout -b <yourname>/<type>-<short-topic>`
   - types: feat, fix, perf, docs, chore
   - examples: `alex/fix-wing-culling`, `sam/perf-grass-lod`
   - If you are an AI agent and don't know the person's name, ask for it once. Do not invent one.

## Rules
- Never commit or push directly to `main`. It is protected: changes go through a pull request from `dev`, need the owner's review, and all tests must pass.
- Do not commit directly to `dev` either. Open a pull request from your branch into `dev`.
- Never force-push to `main` or `dev`. Never rewrite shared history.
- One topic per branch and per pull request. Keep changes small.
- Before opening a pull request, run: `npm run typecheck`, `npm test`, `npm run build`. All three must pass.
- Do not commit: `original-source/`, `*.zip`, `node_modules/`, `dist/`, large binary files, secrets or API keys.
- `original-source/` is a read-only reference copy of the original game. Never edit it.
- Do not delete or rewrite someone else's branch.
- If tests fail and you can't fix them, say so in the pull request. Do not skip or delete tests to make them pass.

## Pull requests
- Target `dev`, not `main`. Only the owner merges `dev` into `main`.
- Describe what changed, why, and how you tested it (include FPS and the URL used, e.g. `?debug=hud`, if the change affects visuals or performance).
- List anything you could not check.

## Project notes
- Stack: TypeScript, Vite, Three.js WebGPURenderer with TSL, WebGL2 fallback. Tests use Vitest.
- Useful URLs: `?hud` (stats, normal camera), `?debug=hud` (stats + debug fly camera), `?webgl` (force WebGL2), `?quality=low|high`, `?scale=`, `?trees=0`, `?treelod=0`, `?grass=1`, `?shadows=1`, `?post=0|1` (on by default for high), `?fog=1`, `?shafts=N` (light-shaft steps), `?still=SECONDS` (freeze the guided ride at that time, for same-spot FPS and screenshot comparisons).
- See PORTING_PLAN.md and FIDELITY.md before starting visual or performance work.
- Performance target: 30 FPS on Intel Iris Xe. Always compare FPS before and after a change, in the same spot.
