# Contributing to BloumeID

Thanks for your interest! Bug reports, ideas, documentation fixes, translations and code are all welcome.

## Before you start

- Search the [existing issues](https://github.com/BloumeSAS/BloumeID/issues) first.
- For a large change, open an issue to discuss it before writing code.
- The project is a **pnpm monorepo**: `apps/web` (Next.js console + API) and `packages/bloumeid` (the `@bloume/id` SDK). See the README for the full setup (PostgreSQL + Valkey / Redis).

## Development setup

```bash
git clone https://github.com/BloumeSAS/BloumeID.git
cd BloumeID
pnpm install
cp .env.example .env      # then fill in the database / cache URLs
pnpm dev
```

## Checks before opening a pull request

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

## Guidelines

- **TypeScript strict**, no `any` unless unavoidable.
- Every UI string goes through the translation dictionaries (all existing languages).
- New fingerprint signals must be deterministic and documented; never collect more personal data than needed.
- One topic per pull request.

## Commit messages

[Conventional Commits](https://www.conventionalcommits.org/): `feat(scope): …`, `fix(scope): …`, `docs: …`, `chore: …`.

## Good first issues

New here? Look for issues labelled
[`good first issue`](https://github.com/search?q=org%3ABloumeSAS+label%3A%22good+first+issue%22+state%3Aopen&type=issues)
or [`help wanted`](https://github.com/search?q=org%3ABloumeSAS+label%3A%22help+wanted%22+state%3Aopen&type=issues)
across all BloumeSAS repositories. Comment on the issue to say you are working on it, and ask questions there.

## Dependencies

- **Dependabot** opens weekly pull requests (minor and patch versions, grouped). They are merged **only when CI is green** — CI is what checks compatibility.
- **Major versions** (NestJS, Vite, React, TypeScript…) are never bumped automatically: a major upgrade is its own pull request, tested by hand.
- Pull requests adding a dependency with a known high / critical vulnerability or a GPL / AGPL license are blocked by the *Dependency review* check.

## Releases

Releases are cut by the maintainers (version bump, tag, GitHub release, Docker image, npm SDK).

## Security

Never report a vulnerability in a public issue: see [SECURITY.md](SECURITY.md).

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
