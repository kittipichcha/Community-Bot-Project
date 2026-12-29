# PR and protection validation

## Public PR hygiene check

`validatePublicPrMetadata` in `scripts/governance/pr-validation.mjs` and `.github/workflows/pr-validation.yml` run on `pull_request` events without credentials (`contents: read`, no `pull_request_target`, no `secrets.*`, and no private source URLs). They check branch naming, base branch (`dev` or `main`), head SHA format, `AC-<n>` format, and one linked public repository issue via the public GitHub API. This check is untrusted PR-head hygiene only and is not an enforcement boundary for private planning sources or acceptance criteria membership.

## Trusted default-branch governance validation

`validatePr` in `scripts/governance/pr-validation.mjs` validates a full normalized trusted snapshot by composing `validateSources`, `validateTraceability`, and planner `resolveContext`, and enforcing canonical active issue identity, `issue.github` `{ repository, issueNumber, issueUrl, prNumber }` ownership, linked issue URL consistency, and non-empty `issue.acceptanceIds` membership.

`runTrustedGovernance` in `scripts/governance/trusted-governance.mjs` and `.github/workflows/trusted-governance.yml` run only from the default branch (`workflow_dispatch` and `schedule`, never `pull_request_target` or PR-head checkout) with least-privilege read permissions (`contents`, `issues`, `pull-requests`, `checks`). In `validate-pr` mode, it rereads current live PR and issue metadata before invoking `validatePr`. In `reconcile` mode, the module delegates to `reconcile` with `dryRun: true` and `writeEnabled: false` by default, but the CLI and workflow provide no live Google Sheets adapter or source collector. Their scheduled reconcile invocation cannot synchronize the Sheet and fails closed when its required inputs are absent. Missing, unreadable, or stale trusted snapshots and missing adapters report `MISSING_TRUSTED_SNAPSHOT` or `MISSING_TRUSTED_ADAPTER`; CLI output emits sanitized codes and IDs only. Live Sheet status updates follow `agent-sheet-updates.md` through an authorized agent session.

## Branch protection verification

`validateProtection` audits supplied rules and all configured required checks on the current head. It requires an author and accepts `requiredApprovals: 0` for a solo maintainer. When approvals are configured, they must come from distinct independent reviewers, using each reviewer's latest timestamped state. Pull requests, blocked direct pushes, and successful required checks on the current head remain required. This local validator does not configure or change hosted branch rules; hosted ruleset configuration and live trusted-source trial execution remain Not Run and must be verified separately. GitHub issue #4 AC-03 and its linked Implementation Issues row now allow zero reviewer approvals for the solo-maintainer workflow.
