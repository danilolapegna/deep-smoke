# Changelog

All notable changes to this project are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.0] - 2026-12-16

Published on GitHub. deep-smoke is not on the npm registry; install it from the
repository as the README describes.

### Added

- **Layout check at four widths.** Every route is measured at 375, 768, 1024
  and 1440 pixels for a page that scrolls sideways and for content cut off by
  an element that clips its own overflow. Deliberate clipping is left alone:
  text truncated with an ellipsis, line clamps, screen-reader-only text, form
  controls and media, and anything inside an element marked
  `data-visual-clipping-allow`. Configure the widths in `layout.viewports`,
  switch the check off with `checks.layout`. A page that renders nothing is
  reported as blank and not measured.
- **The crawl waits for the app to answer.** Before the first route, the base
  URL is polled for up to `startupTimeoutMs` (30 seconds by default,
  `--startup-timeout-ms`). If nothing answers, the run stops with exit code 3
  and judges no route, instead of reporting every route of a server that was
  still booting as broken. A server that answers with an error status is
  crawled, so its failures are reported route by route. The CI example no
  longer needs a separate `wait-on` step.
- **`loginRoutes`**, the routes where signed-out visitors are sent. They are
  never treated as protected, which makes an app with every page behind the
  login checkable: declare `protectedPrefixes: ["/"]` and
  `loginRoutes: ["/login"]`.
- **`navigationDelayMs`** (`--navigation-delay-ms`), a pause before every page
  load for servers that rate-limit a burst of requests from one client.
- **`browser.ignoreHTTPSErrors`** (`--ignore-https-errors`) for an app served
  over HTTPS with a self-signed certificate.
- Evidence records the layout widths in `declared.layout` and, per route, the
  widths actually measured in `results[].layoutViewports`.
- `layoutProblems`, `layoutCoverageProblems`, `isProtectedPath`,
  `waitForServer` and `DEFAULT_LAYOUT_VIEWPORTS` in the programmatic API.

### Changed

- **Level 3 verification requires the layout check** when the configuration
  enables it, which it does by default: every route must have been measured at
  every configured width. Evidence written by 0.1.0 has no layout measurement,
  so `verify --level=3` rejects it. **Upgrade note:** re-run the level 3 crawl
  after upgrading, or set `checks.layout` to `false` to keep the old bar.
- A configuration with `"/"` in `protectedPrefixes` must now list its sign-in
  route in `loginRoutes`. Without it, every redirect to the sign-in page was
  read as the visitor staying inside the protected area, so the anonymous rule
  always failed and a broken sign-in could never be detected. The run stops
  with a configuration error that says what to add.
- A level 3 run with `protectedPrefixes` and no signed-out persona stops with
  a configuration error (exit 2). A personas list replaces the default
  anonymous visitor, so a list of signed-in personas used to crawl the
  protected area, never test the guard, and pass as the gate.
  **Upgrade note:** add `{ "id": "anonymous" }` to such a list.

### Fixed

- A run with nothing to visit passed. When `--only`, or every route and seed of
  a persona, named only routes matched by `ignoreRoutes`, the crawl visited zero
  routes and reported PASS. It now stops with a configuration error (exit 2)
  that names the conflict.
- A misspelt key inside a configuration section, such as
  `http.thirdPartyIsFatall`, was ignored and the default stayed in force. It is
  now an error, as it already was at the top level. Keys starting with `_` are
  comments at every level, `checks` included, where they used to be rejected.
- An auth module that does not exist, or does not export the named function,
  was recorded as a persona error and the run exited 1. It is now a
  configuration error and exits 2, like a missing storage state file.
- `checks.authRedirects: false` did not switch the authentication rules off.
  The rules checked on every route a persona visits still ran, at every level,
  so an app that shows its sign-in form at the protected URL itself always
  failed. The switch now governs them as well as the level 3 probes.
- The installed command did nothing when started through the symbolic link
  that npm creates for a package binary. Fixed on `main` on 5 October 2026 and
  released in this version.

## [0.1.0] - 2026-08-06

First public release.

### Added

- **Three smoke levels.** Level 1 visits one route plus a probe of a URL that
  should not exist. Level 2 covers a feature surface, signed out and signed in,
  following links one hop. Level 3 walks the entire reachable route tree as every
  declared persona and checks the authentication rules.
- **Seven failure classes, each individually switchable:** uncaught exceptions,
  error boundaries, blank screens, HTTP 4xx and 5xx on navigation, broken
  same-origin assets, console errors matching a configurable severity and pattern
  set, and authentication rule violations.
- **Pluggable authentication** with four strategies: `none`, `form`,
  `storageState` and `module`. No auth provider is special-cased. Secrets are
  referenced as `env:VARIABLE_NAME` and never printed.
- **Authentication rules at level 3:** a protected route must redirect an
  anonymous visitor, and a public route must not bounce a signed-in one. Declared
  rules are probed explicitly rather than inferred from wherever the crawl
  happened to reach.
- **Session engagement check.** An authenticated persona whose every protected
  route redirected away fails the run, instead of reporting a healthy crawl of
  the sign-in page as coverage of the application.
- **Evidence files** in `.deep-smoke/L<level>-<commit>.json`, recording the
  verdict, the per-route detail, the declared scope and the commit the crawl ran
  against. The same object is what `--json` prints.
- **`verify` subcommand** with a commit-bound freshness rule: evidence is valid
  for the commit it was produced from, or a later commit with no change under the
  configured behaviour paths. Every uncertain case, including a shallow clone and
  a failing git command, resolves to stale.
- **Anti-cheat measures in `verify`:** totals are always recomputed from the
  per-route results rather than read from the file, so an edited total contradicts
  itself; evidence must embed a commit present in the repository history; level 3
  rejects truncated and `--only` scoped runs, and requires every declared persona
  to appear.
- **Retry-once on failure**, on a fresh page, so only reproducible failures are
  reported. Routes that pass on the retry are recorded as flaky.
- **Route identity de-duplication.** Identifier-shaped segments collapse to
  `:id` so a detail page is crawled once, while navigation always uses a real
  path that was observed in a link.
- **Redirect destinations are crawled.** A sign-in page usually exists only at
  the end of a guard, and a crawl that never opens it has not tested the page
  most visitors see first.
- **Browser fallback.** When no bundled browser is installed, a system
  Chromium-family channel is tried automatically. When everything fails, the
  error reported is the one from the supported path.
- **Three exit codes**, separating a failing app (1) from a wrong command (2)
  from a machine that cannot run browsers (3).
- Programmatic API exporting both the runner and the pure judgement functions.
- Test suite on `node --test` with no dependencies, including a fixture site
  served over localhost and crawled for real. Browser-dependent tests skip with a
  printed reason when Playwright is absent.

[Unreleased]: https://github.com/danilolapegna/deep-smoke/commits/main
[0.2.0]: https://github.com/danilolapegna/deep-smoke/compare/8c5a73d...main
[0.1.0]: https://github.com/danilolapegna/deep-smoke/tree/8c5a73d
