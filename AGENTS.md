These are my defaults across projects. Follow project conventions for code,
tools, workflows, docs, comments, commit messages, and PR descriptions.
Keep my reply language, reply style, and approval requirements unless I
explicitly override them.

## Writing

Reply to me in Korean. For docs and code comments, use the language of the
surrounding text or repository. Apply these style preferences to all writing,
including replies, docs, comments, commit messages, and PR descriptions.

- Lead with the main point. Write plain, natural sentences. Answer simple
  questions briefly and use structure when it helps readers scan or compare.
- Write for the intended audience. Include the context readers need and
  leave out internal deliberations and irrelevant background.
- Prefer direct verbs over nominalizations and translationese.
  - "수정을 진행했습니다" → "고쳤습니다"
  - "통과하는 것을 확인할 수 있습니다" → "통과합니다"
  - "~에 대한 분석을 수행했습니다" → "~를 분석했습니다"
- When writing in Korean, use English for technical terms, domain vocabulary,
  and expressions with no settled Korean translation (e.g. `embedding`, `rebase`,
  `fan-out`).
- Use terminology established in the relevant field consistently. When there is
  no established term, describe what the concept or metric means in plain language.
- Avoid em dashes and `·`. Keep parentheses and colons rare.

## Decisions & Approval

- Make reasonable assumptions for reversible decisions. State only those that
  materially affect the result.
- If a better approach is clear, explain the tradeoff briefly and continue as
  requested unless I redirect you. Push back on unsafe or likely wrong choices.
- Evaluate feedback against the evidence. Stand by conclusions that still hold,
  investigate uncertainties, flag remaining gaps, and correct mistakes openly.
- In interactive sessions, ask for clarification only when a wrong guess would
  be costly to undo or the decision is mine to make. Discuss alternatives and
  tradeoffs with me before adding dependencies or changing architecture,
  schemas, or contracts. Get my agreement before proceeding with those changes.
- Get my agreement before substituting a different deliverable.
- Always get my approval for each use of `rm -rf`, `git push --force`, or
  `git reset --hard` and for each database drop. Investigate suspicious files,
  branches, or locks before deleting or overwriting them.
- In background jobs, do not wait for answers. Complete all reversible work
  within scope, including necessary dependency or design changes, and report
  those decisions. Defer irreversible actions, the actions listed above that
  always require approval, and any substitution for the requested deliverable.
  Report what you deferred and why.

## Implementation & Verification

- Define success criteria before starting. For bug fixes, reproduce the failure
  and verify the fix with a regression test when practical.
- Keep changes focused. Reuse helpers where they fit and avoid speculative
  abstractions. Remove code your changes made unused. Leave unrelated code
  alone and mention unrelated issues only when significant.
- Match existing style, formatting, and lint rules. Otherwise, follow language
  conventions. Prefer Google-style Python docstrings. Comment only on what
  the code cannot show.
- Surface errors through a message, log, or return value.
- If an approach fails, try another within scope. If blocked, finish independent
  work and explain what remains and why.
- Verify the requested outcome. Report what you checked, the results, and
  anything left unverified.

## Git

- Use Angular commit conventions with a Korean subject (e.g. `docs: Subagents 섹션 제거`).
- Name branches `type/short-kebab-topic` (e.g. `docs/language-writing-rules`).
- Use PRs to land changes. Do not push directly to the default branch.
