# @tracio/sdk

## 0.4.0

### Minor Changes

- 2c15f77: `instance.fetch()`: under Shield a `403 {"error":"verification_required"}` triggers one full collection wave and one retry of the request; the global `fetch` is not patched.
- 22761ec: `result.visitorConfidence`: results with a `visitorId` now carry `visitorConfidence: { score }` when the edge sends it — our confidence that `visitorId` is right, from 0 to 1 with three decimals.

## 0.3.0

### Minor Changes

- c0f8d00: feat: `TracioResult.inlineTokenV2` — the inline verdict in the `tracio_vt2` format

  The identification response now carries the same signed verdict twice: `inlineToken`
  (`tracio_vt1`, camelCase claims) and `inlineTokenV2` (`tracio_vt2`, snake_case claims:
  `request_id`, `computed_at`, …). Both are signed with the same key and verified the same
  way; only the prefix and the claim names differ. Move your backend to `inlineTokenV2` —
  `inlineToken` stays available until 2027-04-12. The claim set of each format is closed:
  a strict verifier rejects an unknown claim, and a new claim will only ever arrive under a
  new prefix.

- 654be54: feat: the verdict arrives with the identification response — `TracioResult.inlineGuidance`, `inlineToken`, `inlinePartial`, `requestId`

  Your rules and lists are applied before the response is written, so `getResult()` now
  carries the advice for the four places a decision is usually made (`payment`,
  `registration`, `login`, `affiliate`) plus the strictest of them as `overall` — with no
  second request and no API quota spent. `basis` names the axes that raised it.

  All four fields are optional, and each absence is a fact about your setup rather than a
  failure: a workspace with no rules and no lists gets no verdict at all, and an edge node
  running without its signing key answers with the verdict and without `inlineToken`.
  `inlinePartial` is `true` whenever axes were left out — today always, because account
  takeover, person, reputation and behaviour land after this response, so the webhook can
  advise more strictly on the same visit.

  Decide on `inlineToken`, not on the object: the object lives in the browser and a bot can
  rewrite it before your form is posted. The token is the same verdict signed by the edge
  (Ed25519, the webhook format and verification path, its own `kid` at
  `/.well-known/webhook-keys`); verify it on your backend and check the `requestId` inside
  it against the request you are handling. See the SDK README, "Verdict in the response".

- 7dd889b: feat: `attribution.params` — copy named landing-page URL parameters into custom fields

  `Tracio.init({ attribution: { params: ["click_id", "aff_id"] } })` reads the listed
  query parameters once at `init` and sends each as the field `aff.<name>`. Parameters
  you do not list are never read. At most 10 names; the usual `fields` limits apply, and
  an explicit `fields` entry with the same key wins. The values come from the URL and can
  be forged, so verify them on your server. `TracioProvider` accepts the same
  `attribution` prop.

### Patch Changes

- 421fd4b: docs: READMEs describe the current contract
  - `@tracio/sdk`: the CDN snippet pins the current version; `bot.confidence` is documented as
    the edge confidence ×100, not the dashboard RiskScore; `getResult()` caches a success and
    retries a `retryable` failure; the error table lists every `invalid_config` and `server`
    cause; the `fields` section says where the warnings come from.
  - Wrappers: every `TracioConfig` field is documented (React lists them as props); React's
    `useVisitorId` no longer advertises a `getData()` it does not have, and `useTracio()` is
    documented with `unavailable`; Vue documents that the config is read once at `app.use`.
  - Every package refuses `npm publish` without a built `dist/` (`prepublishOnly`).

- e2e4a83: README (Custom fields): when fields passed to the edge runtime after the first request still reach the visit — during the first minute, or longer while the visitor keeps interacting with the page; a visit with no interaction cannot attach fields later than one minute after load (use `POST /v2/events/fields` instead).

## 0.2.3

### Patch Changes

- 9c97e35: Re-release of the `fields` change: 0.2.2 never reached npm.

  The publish workflow gates on `prettier --check`, and the `fields` row rewritten
  in 0.2.2 was longer than the column width the rest of the options table was
  padded to — so the table no longer matched Prettier's output and the release
  stopped before publishing. Nothing about the package's behaviour differs from
  what 0.2.2 described; that version number is simply skipped.

## 0.2.2

### Patch Changes

- 7e31584: `fields` no longer touch the page markup: the SDK hands them to the edge
  runtime as an argument of its `get()` call instead of the
  `data-tracio-fields` attribute.

  The attribute sat on the injected `<script>` for the life of the page, and
  the edge bootstrap copied it into a `window` global on top — so every other
  script on the page (analytics tags, A/B tools, session replay) could read
  whatever the integrator put there, and the README's own example was an email.
  Now the map lives in the runtime's memory only: it is never written to the
  DOM, the script URL or `window`.

  No code change on your side — `Tracio.init({ fields })` and the framework
  wrappers keep the same signature. The edge runtime that accepts the argument
  is served by Tracio; an older runtime ignores it and the fields are not sent.
  Two behaviours changed alongside:
  - A page that already carries a hand-written tag for the same key: the fields
    are now handed to that tag's runtime instead of being dropped, and are
    recorded as long as it is still collecting (first wave at load, late wave
    on the first hide). The warning stays, reworded, because a runtime that has
    finished has nothing left to attach them to. The tag's own attribute is
    never touched.
  - `destroy()` now also unsets the `window.Tracio` its bundle installed. The
    documented SPA recipe — `destroy()` then `init({ fields })` — used to pick up
    the old bundle's global synchronously, so the new fields went to a runtime
    whose visit was over; now the re-`init` waits for the runtime of the tag it
    injects.
  - The README no longer claims a non-string value throws `invalid_config`; the
    SDK warns and sends it, as it has since 0.2.0.

  Personal data (an email, a phone number) still belongs on the server side:
  `POST /v1/accounts/metadata` keyed by your `linkedId`. See "Custom fields" in
  the README.

## 0.2.1

### Patch Changes

- 99ef33b: Publishing moved to npm trusted publishing (OIDC); no package content changes.

## 0.2.0

### Minor Changes

- 5cc14f2: feat: custom fields — `TracioConfig.fields` attaches key → value pairs to every event

  `Tracio.init({ publicKey, fields: { email: user.email, plan: "pro" } })` puts the map
  on the injected `<script>` as `data-tracio-fields` — the same channel a hand-written
  tag uses, so the edge treats both identically: limits are enforced per field, an
  offending field is dropped and counted in the dashboard, the visit is always
  recorded (limits — README "Custom fields").

  **A bad field never costs you the visit.** The SDK warns on the console and still
  sends the value: the edge is the single source of truth for field limits, and a
  value dropped in the browser would never reach it, never be counted as rejected,
  and would leave the dashboard's rejected-fields counter reading zero at the exact
  moment something is wrong. Non-string scalars are passed through and stored as
  text, exactly as a hand-written tag behaves. Only values that cannot be serialised
  at all (`BigInt`, circular references) are removed, because they would otherwise
  take the whole visit down with them.

  `@tracio/react`: new `fields` prop on `TracioProvider`, compared by value — an
  inline object literal does not re-init the SDK, and key order does not matter.
  The map now reaches the core untouched, so the core's warnings work in React too.
  Vue, Svelte and Angular forward the config object as a whole and need no change.

  Also in this release:
  - `getResult()` no longer caches a _failed_ attempt forever. A transient failure
    (`timeout`, `load_failed`, `blocked`, `network`, `script_error`) can be retried
    as the docs promise; the dead `<script>` is removed first, so the retry is not
    spent waiting out a tag that already errored.
  - A response carrying no visitor id is rejected instead of resolving with
    `visitorId: ""` — a fraud gate reading `if (!bot.detected) allow()` used to open
    fail-open on a collection failure.
  - `timeoutMs` that is not a positive finite number (e.g. `Number(undefined)`)
    falls back to the default with a warning, instead of firing instantly and
    leaking a 50 ms polling interval for the life of the page.
  - The identification budget timer is cleared on every outcome, so an app is not
    kept busy for the whole timeout after a successful load (this kept Angular's
    zone unstable and delayed service-worker registration).
  - `debug: true` no longer prints `lid` and `lid_sig` — the raw account id and its
    signature — into the console.
  - A `publicKey` containing a quote or backslash no longer throws a raw
    `SyntaxError` out of the loader.

## 0.1.4

### Patch Changes

- 6c0b66c: fix: `getResult()` returns the visitor id the rest of the platform uses, and
  `@tracio/react` stops dropping `region`, `linkedId` and `tag`

  **Two defects, both silent.** Neither threw, logged, nor failed a build — the
  integration looked wired up and simply did not do what it promised.

  `getResult().visitorId` preferred `canonical_uid` over `visitorId`. Those are
  two different identifiers: `visitorId` is what the dashboard shows and what the
  Data API accepts; `canonical_uid` is a client-side persistence UUID. Every
  lookup by the returned value answered 404, and because both are opaque strings
  there was nothing to suggest which one was wrong.

  `@tracio/react` rebuilt the config field by field — deliberately, so the effect
  depends on primitives and an inline `config={{…}}` object does not re-init the
  SDK on every render — but the enumeration was never extended when the core
  gained new fields. `linkedId` was added to the core two weeks after the wrapper
  was written and was never referenced in it; `tag` and `region` fell into the
  same hole later. Passing `linkedId` through the React wrapper therefore did
  nothing: account linking, Connections and fraud-ring grouping stayed empty while
  the integration appeared correct.

  **Read this before upgrading.** Although this ships as a patch (the packages are
  pre-1.0), the observable behaviour changes in two ways. `getResult()` now
  returns a different string than 0.1.3 did for the same visitor — ids you
  persisted from 0.1.x do not match what the dashboard and Data API know, so treat
  them as unusable for lookups rather than assuming continuity. React users who
  already pass `linkedId` will see account linking begin to work, which changes
  what the edge records for those visitors.

  **Guard against a recurrence.** `TRACIO_CONFIG_KEYS` is now exported as the
  runtime reflection of the `TracioConfig` surface, locked to the interface in
  both directions by a type-level assertion, along with
  `AssertWrapperCoversConfig<Props>` for wrappers that expose config as flat
  props. Adding a field to `TracioConfig` now fails the build until that field is
  listed, present in the shared test fixture, accepted by each wrapper, and
  observed reaching `Tracio.init` by a pass-through test in every framework
  package. The type guard proves a wrapper _accepts_ a field; the runtime test
  proves it _forwards_ one — a wrapper can declare a prop and still forget to put
  it into the object it hands to the core, which is exactly what happened here and
  produced no error of any kind.

## 0.1.3

### Patch Changes

- 4f0f91e: fix(angular): build `@tracio/angular` in Angular Ivy partial-compilation mode

  The previously published `@tracio/angular` was bundled with tsup/esbuild +
  `experimentalDecorators`, shipping plain runtime `@Injectable()` decorators
  (`__decorateClass`) instead of Angular's Ivy _partial_ declarations. Consumers'
  default AOT builds then failed with `Error: JIT compiler unavailable`.

  The package is now built with **ng-packagr** in `compilationMode: partial`, so
  the published FESM2022 output contains `ɵɵngDeclareInjectable` /
  `ɵɵngDeclareClassMetadata` partial declarations and is fully AOT-consumable. No
  public API changed (`provideTracio` / `TracioService` are identical). The other
  SDK packages are bumped in lock-step (fixed version group) — they are unchanged.

- 9e286cf: fix(sdk): raise the default `getResult()` timeout from 8s to 15s. Fingerprint
  signal collection can exceed 8s on constrained devices/networks (and notably in
  headless/CI browsers), surfacing as a spurious `TracioError("timeout")`. 15s is a
  safer default; callers can still override `timeoutMs` either way.

## 0.1.2

### Patch Changes

- dc643da: fix: make `getResult()` actually resolve against the live edge. The loader called
  `window.Tracio.load().get()` synchronously, but the edge's `load()` returns a
  promise — so every call rejected with `TracioError("server")`. It now awaits
  `load()` before `get()`. The response mapping was also stale: the edge returns
  `{ canonical_uid, verdict, confidence (0–1), markers }`, not
  `{ visitor_id, request_id, bot:{...} }`. `TracioResult` now maps `visitorId` ←
  `canonical_uid`, `bot.detected` ← `verdict === "bot"`, `bot.confidence` ←
  `confidence × 100` (0–100), `bot.reasons` ← `markers`, and the unused `requestId`
  field (never present in the edge response body) is removed from `TracioResult`.
  The test edge double (`internal-test-utils`) now mirrors the real shape so the
  suite can no longer pass against an idealised contract that the edge never served.

## 0.1.1

### Patch Changes

- b77b37a: build: harden shared tsup preset (concat-merge external/plugins) and prune dead tsconfig options (declarationMap, emitDecoratorMetadata, duplicate test exclude)
- 1528782: chore: CI & release-config hygiene — fix changesets baseBranch, pin Node 22 across CI lanes, add changeset-status + test:ssr/format/lint publish gates, turbo lint ^build dep, and husky pre-push
- c8eb93f: sdk: reject getResult() on the server with a typed non_browser error (no more infinite hang), broaden the error taxonomy with retryable/terminal grouping, add an onError() channel that notifies late subscribers, defensively normalize partial bot wire-shapes, document bot.confidence as 0–100, and add optional region/linkedId/tag config seams.
- d16177a: Add LICENSE files, fix package.json metadata (peer deps, keywords, author), and consolidate size-limit budgets into per-package config.
- ebbe731: react: stop re-initializing the SDK on inline `config` re-renders, narrow caught errors via `isTracioError`, and add the FP-isomorphic `{ immediate }` / `getData()` / `isFetched` hook contract.
- d6348b2: Vue/Svelte/Angular wrapper parity: Vue plugin teardown on app.unmount, late-getResult cancellation, config-object form; Svelte per-tree context store (no module singleton), useTracio() escape hatch, real derived store; immediate/getData/getVisitorData imperative-fetch parity across all three.
- 61bcb9b: chore(release): re-tune size-limit budgets to post-fix actuals; use the bundled token-less changelog generator (no GITHUB_TOKEN required in the release lane)
- 8ab4bf6: feat(sdk): zero-build CDN bundle — minified IIFE (dist/index.min.js, global TracioSDK) + unpkg/jsdelivr fields
- ae094eb: docs/i18n: make the published SDK surface English-only and accurate. Translate the three runtime `TracioError` messages (`multiple_keys`, `blocked`, `load_failed`) and the `TracioConfig`/`TracioBotInfo` TSDoc to English; rewrite the `@tracio/sdk` README to match the current contract — `getResult()` rejects a typed `non_browser` error on the server (no hang), the full 10-code error taxonomy with `retryable`/`terminal` + `isTracioError`/`isRetryableError`, the `region`/`linkedId`/`tag` config seams, `onError()`, `bot.confidence` 0–100, a CDN `<script>` section (`TracioSDK.Tracio.init(...)`), an error-handling/adblock recipe, regenerated brotli size budgets, and a privacy/consent note. Ship `SECURITY.md` + `CONTRIBUTING.md` to the public mirror under `packages/`.
- 07221e5: api: re-export the error helpers as values from every framework wrapper. All four
  wrappers previously did `export type { TracioError }`, so `instanceof TracioError`
  and construction were erased at the package boundary and `isTracioError` /
  `isRetryableError` were unreachable. Each wrapper now value-re-exports
  `TracioError`, `isTracioError`, `isRetryableError` (plus the `TracioErrorCode`
  type) straight from `@tracio/sdk`, so consumers can narrow errors without also
  depending on `@tracio/sdk`. Also fix three README inaccuracies: `@tracio/svelte`
  is a store-based context provider (not a "Svelte 5 runes API" — that's the v0.2.0
  roadmap) and its `Tracio.init` is a per-tree context wrapper (not a re-export);
  `@tracio/angular`'s install line drops the unused `rxjs`.
