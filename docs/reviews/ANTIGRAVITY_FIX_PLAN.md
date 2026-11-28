# UTE Cinema — Antigravity Fix Plan

Implement in order. Do not change backend contracts, authentication semantics, booking hold/countdown behavior, payment provider integration, or admin/staff scope.

## Phase 1 — Critical and functional regression fixes

1. UTE-P1-001 — CheckoutPage / booking.test.jsx: stabilize confirmation CTA accessible name and conditional quote state; preserve seat IDs, combos and payment choices. Add valid-quote, invalid-voucher and counter-payment smoke tests.
2. UTE-P1-002 — QuickBookingBar, CinemaMotion, SocketContext and shared files: remove synchronous setState effects, split non-component exports, remove unused imports and empty blocks. Acceptance: lint clean with no suppression.

## Phase 2 — Connectivity and authentication verification

3. Run localhost backend + frontend smoke matrix for /api, refresh-token, 401/403/502, CORS, Google OAuth, OTP and forgot-password using test identities only. Record network/console evidence; do not bypass security.
4. Verify public tunnel separately; if localhost passes and tunnel fails, document infrastructure cause rather than hardcoding a temporary URL.

## Phase 3 — Color, lighting and hierarchy

5. UTE-P2-002 — customer-theme.css and shared page surfaces: introduce Projection House tokens and measured overlays. Preserve scoped .ute-customer-scope; run contrast checks.
6. Reduce hero/card overlay opacity and add warm neutral editorial section on home/promotions; keep transactional pages graphite and calm.

## Phase 4 — Shared interaction components

7. UTE-P2-001 — build accessible Select/Combobox/Popover primitive; migrate quick booking, header cinema selector, filters and 3D quality/seat selectors where beneficial. Preserve event/value contracts.
8. Add focus, Escape, outside click, collision, loading/empty/disabled states and mobile native fallback.

## Phase 5 — Global transition architecture

9. Add CustomerLayout route-transition boundary with 220–360ms projector reveal; preserve scroll restoration, pending requests, form state, seat hold and countdown.
10. Add poster shared-element handoff only for detail routes; fallback crossfade when data/target is absent. Measure long tasks.

## Phase 6 — Authentication experience

11. AuthPages: implement split-panel morph (460ms desktop, 300ms mobile), stagger fields 24ms, keep URL mode, focus, validation, Google, OTP and redirects intact.
12. Add friendly loading/success/error states and screen-reader announcements; no fake network delay.

## Phase 7 — Signature cinematic effects

13. Add Living Cinema halo and Projector Focus as decorative progressive enhancement with reduced-motion/low-power fallback.
14. Add Ticket Reveal on success; content must be immediately available and animation must not gate navigation/download.

## Phase 8 — Visual assets and art direction

15. Audit local JPG/SVG/GLB assets for crop, dimensions, alt text and payload. Generate only non-fictional generic ambience; never fabricate a real venue/poster.
16. Convert large raster assets to WebP/AVIF with fallback and explicit dimensions to prevent CLS.

## Phase 9 — Customer page UX

17. Home/movies/detail: establish one featured editorial composition and direct showtime CTA.
18. Showtimes/cinemas/promotions: date strip, grouped rows, actionable empty states, concise copy.
19. Booking/checkout/success: sticky summary, clear stepper, stable totals, ticket reveal.
20. Profile/tickets: mobile-first ticket hierarchy, QR/code visibility and policy disclosure.

## Phase 10 — Responsive, accessibility and performance

21. Test 1920×1080, 1440×900, 1366×768, 768×1024, 390×844 and 360×800; capture screenshots and console/network logs.
22. Keyboard/screen-reader pass; contrast and focus evidence; test prefers-reduced-motion.
23. Lazy-load Three.js/trailer and route chunks; target ≤350 kB gzip initial discovery JS; measure LCP/CLS/INP and 60fps on mid-range mobile.

## Phase 11 — Final verification

Run npm run lint, npm run build, npm test -- --run, browser smoke tests for guest browse → detail → showtimes → booking → checkout → success, auth mode switching, and admin/staff host isolation. Attach screenshots/trace only when actually captured.

## Handoff directive

Implement phases in order, starting with UTE-P1-001 and UTE-P1-002. Every PR must list preserved API/event/auth/hold behavior, include an acceptance test, and avoid broad rewrites. Do not add motion without a reduced-motion fallback and performance budget. Do not mark a phase complete from source inspection alone; require corresponding runtime evidence.
