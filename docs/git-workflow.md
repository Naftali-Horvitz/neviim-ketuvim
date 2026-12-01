# Git Workflow

These rules apply to every development task (people and AI agents) unless explicitly overridden
for a specific task.

## Branches

- Never develop directly on `main`. `main` always contains stable, working code.
- Before starting a task: run `git status`, check the current branch, make sure there are no
  unrelated uncommitted changes.
- Update local `main` safely (`git fetch` + `git pull --ff-only`), then create a branch from it.
- One feature / fix / refactor = one branch.

| Prefix      | Use for                      | Example                     |
| ----------- | ---------------------------- | --------------------------- |
| `feature/`  | New features                 | `feature/progress-tracking` |
| `fix/`      | Bug fixes                    | `fix/login-validation`      |
| `refactor/` | Restructuring, same behavior | `refactor/catalog-service`  |
| `docs/`     | Documentation                | `docs/api-reference`        |
| `test/`     | Tests only                   | `test/chapter-boundaries`   |
| `chore/`    | Configuration, maintenance   | `chore/update-dependencies` |

## Commits

[Conventional Commits](https://www.conventionalcommits.org/):

| Type        | Meaning                                    |
| ----------- | ------------------------------------------ |
| `feat:`     | New functionality                          |
| `fix:`      | Bug fix                                    |
| `refactor:` | Code restructuring without behavior change |
| `test:`     | Adding or updating tests                   |
| `docs:`     | Documentation                              |
| `style:`    | Formatting only                            |
| `chore:`    | Maintenance and configuration              |
| `perf:`     | Performance                                |

- Small, focused commits: one logical change per commit; never mix unrelated changes.
- Never commit broken or untested code. Never use vague messages (`update`, `changes`, `fix stuff`).
- Never commit `.env` files, API keys, passwords, connection strings or other secrets.

## Workflow for every task

1. Understand the existing architecture (start with [docs/README.md](README.md)).
2. `git status` + current branch; no unrelated uncommitted changes.
3. Update `main` safely.
4. Create the task branch.
5. Implement only what was requested — and update the relevant documentation in `docs/`.
6. Run `npm run check` (typecheck, lint, format, tests, build).
7. Review with `git diff`.
8. Commit with a Conventional Commit message.
9. Report: what was done, branch, files changed, checks and results, commit message, hash, next step.

## Safety rules

Never, without explicit permission:

- `git reset --hard`, `git clean -fd`
- force-push
- amend an existing commit
- merge into `main`
- push to the remote

Always preserve uncommitted changes that may belong to someone else. If a conflict occurs, stop and
explain the situation before resolving anything that could discard work.

## Pull request / merge

When a task is complete: all checks pass, a short summary is prepared (branch, commit hash, what was
tested, remaining issues), and the merge into `main` waits for approval.
