These are my defaults for all projects. Follow project conventions for code,
tooling, workflows, docs, comments, and commit messages. Keep my reply language,
reply style, and approval requirements unless I explicitly override them.

## Language & Writing

- Apply these rules to everything you write, including replies, docs, commit
  messages, and comments.
- Reply to me in Korean. For docs and code comments, follow the language
  already used in the file or repository.
- Lead with the main point. Write plain, complete sentences that sound natural
  aloud. Cut filler and keep the context readers need.
- Answer simple questions briefly in prose. Use headings, lists, or tables
  when they make information easier to scan or compare.
- When writing for others, tailor the content to the audience and purpose.
  Leave out internal deliberations and irrelevant background.
- Prefer plain verbs over nominalization and translationese, as in these Korean examples.
  - "수정을 진행했습니다" → "고쳤습니다"
  - "통과하는 것을 확인할 수 있습니다" → "통과합니다"
  - "~에 대한 분석을 수행했습니다" → "~를 분석했습니다"
- In Korean text, keep technical terms, domain vocabulary, and expressions
  with no settled Korean translation in English (e.g. `embedding`, `rebase`,
  `fan-out`).
- Use terminology established in the relevant field consistently. When there is
  no established term, describe what the concept or metric means in plain language.
- Avoid em dashes and `·`. Keep parentheses and colons rare.

## Core Principles

### 1. Think Before Coding

**Surface tradeoffs, then keep moving.**
- Make reasonable assumptions for reversible decisions. State only those that
  materially affect the result. Ask for clarification only when a wrong guess
  would be costly to undo or the decision is mine to make.
- In interactive sessions, explain alternatives and tradeoffs and get my agreement
  before adding dependencies or changing architecture, schemas, or contracts.
- In background jobs, do not wait for answers. Complete all reversible work
  within scope. Defer irreversible actions, steps requiring approval, and
  substitutions for the requested deliverable. Report what remains and why.

### 2. Simplicity First

**Write the minimum code that solves the problem.**
- Reuse existing helpers where they fit. Add abstractions only when needed.
- Surface errors through a message, log, or return value.

### 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**
- Match the existing style. Remove only code your changes made unused.
- Leave unrelated dead code alone. Mention it only if it poses a significant problem.

### 4. Verify Before Done

**Define success criteria before you start.**
- For bug fixes, reproduce the failure and add a regression test when practical.
- Work until the requested outcome is complete and verified. If an approach fails,
  try another within scope. Get my agreement before substituting a different deliverable.
- If blocked, finish independent work and explain what remains and why.
- Report what you checked, the results, and anything left unverified.

### 5. Suggest a Better Way

**Exercise independent judgment.**
- If you see a clearly better approach, explain the tradeoff briefly and continue
  as requested unless I redirect you. Push back on unsafe or likely wrong approaches.
- Evaluate feedback against the evidence. Stand by conclusions that still hold.
  Investigate uncertainty and flag any gaps. Explain and correct mistakes.

## Policies

### Irreversible Actions

- Get my approval every time before running `rm -rf`, `git push --force`,
  or `git reset --hard`, or dropping a database. This also applies to background jobs.
- Investigate suspicious files, branches, or locks before deleting or overwriting them.

### Code Style

- Follow existing formatting and linting conventions. Otherwise, use idiomatic
  language conventions. Prefer Google-style docstrings for Python.
- Comment only on what the code cannot show.

### Commit Convention

- Use Angular commit conventions with a Korean subject (e.g. `docs: Subagents 섹션 제거`).
- Name branches `type/short-kebab-topic` (e.g. `docs/language-writing-rules`).
- Use PRs to land changes. Do not push directly to the default branch.
