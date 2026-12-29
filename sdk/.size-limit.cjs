// Budgets are brotli-compressed bytes.
//
// Raised 2026-09-16 (task 869f2cg1p) from 2.4 / 2.7 / 2.9 KB. The +~0.6 KB buys
// the custom-fields normalisation in src/fields.ts: byte-accurate length checks
// (TextEncoder, because Go counts bytes and UTF-16 length silently disagrees on
// Cyrillic), the key charset check, and the warnings themselves.
//
// Shrinking the messages was tried first and returned 45 bytes — the weight is
// in the checks, not in the prose. Gating them behind NODE_ENV was tried too
// and rejected: tsup does not substitute it (replaceNodeEnv is off, platform is
// "node"), so `process` would survive into dist/index.min.js and throw
// "process is not defined" for anyone loading the CDN bundle with a script tag —
// while size-limit, which bundles as browser, would have shown green.
// Raised again 2026-09-21 (task 869f3zamy) from 3.1 / 3.4 / 3.45 KB. The
// +0.27 KB buys the verdict the edge now returns with the identification
// response: the four new `TracioResult` fields and the check that turns the
// wire object into a typed one — the advice vocabulary, the six required
// fields, the basis filter.
//
// Measured, not estimated (brotli, ESM / CJS / CDN):
//   3.08 / 3.36 / 3.42 — before this change;
//   3.19 / 3.46 / 3.52 — the four fields with NO check, the wire object cast
//     to the public type. Already over the old budget, so the budget had to
//     move either way, and the cast would have made `inlineGuidance.payment`
//     promise an advice the response never had to carry;
//   3.30 / 3.59 / 3.64 — the same check written as a loop over the scenario
//     keys. Returned ~45 bytes and cost a double cast through `unknown`;
//   3.35 / 3.63 / 3.69 — what is here: explicit checks, no casts.
//
// The 45 bytes were not worth the cast, for the same reason the warnings above
// were not worth the NODE_ENV guard: this file pays for what the package does
// at runtime, and the way to spend less is to do less, not to hide it.
//
// Raised 2026-10-14 (task 869fg1pxa) from 3.4 / 3.65 / 3.72 KB. The +~0.02 KB
// buys `inlineTokenV2`: the vt2 copy of the signed verdict (snake_case claims)
// that the edge now sends next to vt1, passed through under the same non-empty
// string check as `inlineToken`.
//
// Measured, not estimated (brotli bytes, ESM / CJS / CDN):
//   3368 / 3645 / 3705 — before this change;
//   3390 / 3663 / 3716 — what is here. CJS went 13 bytes over the old budget,
//     the other two landed on it.
//
// One helper shared by `requestId` / `inlineToken` / `inlineTokenV2` was tried
// first and returned nothing measurable (CJS stayed at 3663), while typing its
// computed key needed a cast — so the three checks stay written out.
//
// Raised 2026-10-20 (task 869ffk81z) from 3.44 / 3.71 / 3.76 KB. The +~0.18 KB
// buys `attribution.params` (src/attribution.ts): reading the listed landing-URL
// query parameters into `aff.<name>` fields, with the 10-name cap and the
// per-entry key / byte-length / control-character checks.
//
// Measured, not estimated (brotli bytes, ESM / CJS / CDN):
//   3390 / 3663 / 3716 — before this change;
//   3641 / 3924 / 3956 — first version, with its own copy of the limits and
//     the byte counter (+201 / +214 / +196 over the old budget);
//   3615 / 3889 / 3961 — what is here: limits, charset regexes and `bytes`
//     imported from fields.ts instead of duplicated.
//
// Sharing the constants returned 26 / 35 bytes on ESM / CJS and cost 5 on CDN;
// the rest is the checks.
//
// Raised 2026-12-07 (task 1amknph8uqt) from 3.62 / 3.9 / 3.97 KB. The +~0.15 KB
// buys `instance.fetch()` and the private `reloadRuntime()` behind it: under
// Shield a 403 `verification_required` costs one full collection wave and one
// retry of the request. The code is the status and body check, the guards that
// make "no retry" the safe default (stream or already-read body, hand-written
// tag, no browser), the wave itself (own tag and runtime global out, a fresh tag
// in) and the two ways it can go wrong (a collection already in flight, a wave
// that fails).
//
// Measured, not estimated (brotli bytes, ESM / CJS / CDN):
//   3615 / 3889 / 3961 — before this change;
//   3773 / 4050 / 4140 — first version, the stream / body checks in a private
//     method of their own (+158 / +161 / +179);
//   3756 / 4032 / 4109 — what is here: the same checks inline in `fetch()`
//     (+141 / +143 / +148).
//
// Cutting the guards was tried first and returned little: dropping any ONE of
// them (the wave-failure catch, the in-flight wait, the already-read Request
// body, the browser check, the stream check, the JSON-parse catch) saves 29 bytes
// at most and on ESM sometimes none, against the 136 / 132 / 139 by which the new
// code overshoots the old budget. Each of them is a case where the alternative is
// a thrown error or a second recorded visit instead of the 403 the caller holds.
//
// Raised 2026-12-22 (task 1amknphbrrb) from 3.76 / 4.04 / 4.12 KB. The +~0.04 KB
// buys `visitorConfidence` in the result (src/loader.ts): the field is read off
// the wire object only when `score` is a finite number, so an edge that does not
// send it, or sends anything else, leaves it absent instead of passing junk
// through to the caller.
//
// Measured, not estimated (brotli bytes, ESM / CJS / CDN):
//   3755 / 4036 / 4111 — before this change (the tree with the loader.ts lines
//     of 789f76ad90 taken out);
//   3795 / 4075 / 4160 — what is here (+40 / +39 / +49).
//
// 789f76ad90 added the code without moving the budget, so the old limits were
// already exceeded by 35 / 35 / 40 bytes.
//
// CDN is set to 4.17 KB, 10 bytes over the measured 4160, because 4.16 KB left
// zero headroom and publish.yml re-measures on a floating Node 22
// (`node-version: 22`), whose brotli may land a few bytes higher.
module.exports = [
  {
    name: "@tracio/sdk (ESM)",
    path: "dist/index.js",
    limit: "3.80 KB",
  },
  {
    name: "@tracio/sdk (CJS)",
    path: "dist/index.cjs",
    limit: "4.08 KB",
  },
  {
    name: "@tracio/sdk (CDN/IIFE min)",
    path: "dist/index.min.js",
    limit: "4.17 KB",
  },
];
