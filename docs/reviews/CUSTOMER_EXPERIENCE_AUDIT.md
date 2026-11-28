# UTE Cinema — Customer Experience Audit

Review mode: independent, review-only. Date: 2026-11-27 (Asia/Saigon). Scope: customer frontend in cinema-booking; admin/staff were checked only for route/CSS boundary risk. No application source was changed.

## Executive summary

The redesign has a coherent cinema vocabulary (Be Vietnam Pro + Playfair Display, red accent, poster cards, ticket divider, film grain, Framer Motion) and a production build succeeds. The largest quality gap is consistency and verification: the customer surface still relies on native select controls, a near-black token system, repeated rounded-card composition, and motion that is mostly local rather than route-aware. Lint reports many actionable errors and the existing booking test suite has 2 failures, so this is not ready to call release-grade.

Recommended release gate: P1 functional/test failures first, then replace native interaction primitives and establish a measured page-transition system. Treat cinematic effects as progressive enhancement, never as a reason to delay booking.

## Scope, evidence and limits

Inspected router, customer pages/components, API clients, auth/session context, CSS, assets, package scripts, Git history/status, and local HTTP response. Local Vite was reachable at http://127.0.0.1:5173/ (HTTP 200, Vietnamese title). A second Vite process selected 5174 because 5173 was already occupied. Browser visual automation was NOT VERIFIED: Playwright is not installed/resolvable in the available Node runtime and browser-control MCP was unavailable in this session; therefore no screenshot/video, pixel, FPS, Lighthouse, or real credential/payment assertion is claimed. Public tunnel, backend, MySQL, OAuth, OTP and PayPal are NOT VERIFIED.

Commands run:

    npm run build       PASS (Vite 8.2.2; main JS 1,581.46 kB, 3D chunk 645.87 kB)
    npm run lint        FAIL (React hooks, fast-refresh, unused vars and other errors)
    npm test -- --run   FAIL (28 passed, 2 failed in booking.test.jsx)

Git snapshot: TLCN_test has many uncommitted customer redesign files and new assets; HEAD is 2e6eba0. No clean pre-redesign baseline was available.

## Customer routes discovered

/, /movies, /movies/:id, /showtimes, /cinemas, /promotions, /login, /register, protected /booking/:showtimeId, /checkout, /booking-success, /profile, /my-tickets. Customer shell is src/layouts/CustomerLayout.jsx; shared header/footer/trailer/motion/state components are under src/components/common.

## Persona journeys

| Persona | Result | Evidence / confidence |
|---|---|---|
| First visit | PARTIAL / NOT VERIFIED visually; route and content architecture are present; runtime API data and trailer interaction were not exercised. | AppRoutes.jsx, HomePage.jsx; medium |
| Fast booking | P1 risk; Quick booking uses four native selects and effect-driven state resets; checkout tests fail to find the confirmation CTA. | QuickBookingBar.jsx, booking.test.jsx; high |
| New account | PARTIAL; login/register/Google/OTP/forgot-password APIs exist, but no real submission was attempted. | AuthPages.jsx, authApi.js; medium |
| Mobile | NOT VERIFIED; responsive classes exist, but no viewport run or touch audit was available. | source-only; low |
| Returning customer | PARTIAL; profile and my-tickets are routed and protected; backend data not verified. | AppRoutes.jsx; medium |
| Failure states | PARTIAL PASS; CinemaStates maps Axios/network wording and provides retry/empty patterns; API/network permutations not exercised. | CinemaStates.jsx; medium |

## Findings

### UTE-P1-001 — Checkout confirmation contract is failing

Severity/category: P1 / Functional regression. Route: /checkout. Evidence: src/utils/booking.test.jsx lines 90-104 and CheckoutPage.

Impact: automated customer flow cannot locate XÁC NHẬN ĐẶT VÉ; promotion and payment scenarios are blocked. Reproduce with npm test -- --run. Expected: confirmation CTA has a stable accessible name and is enabled only after a valid server quote/payment choice. Actual: 2 tests fail while waiting for the CTA. Root cause is not fully confirmed; likely copy/conditional-render contract drift. Fix by aligning visible text and accessible name (or updating test only if product copy intentionally changed), preserving server quote, hold-seat IDs, combo quantities and counter/PayPal paths. Confidence: High.

### UTE-P1-002 — Lint failures in customer/shared code

Severity/category: P1 / Maintainability and regression risk. Evidence: QuickBookingBar lines 46, 85, 98; CinemaMotion line 23; SocketContext line 17, plus shared/admin files. npm run lint fails with React set-state-in-effect, missing dependencies, fast-refresh export, unused variables and empty-block errors. Remove synchronous derived-state effects, split context/constants, clean imports and add lint to CI without changing booking semantics. Confidence: High.

### UTE-P2-001 — Native selects break branded interaction consistency

Severity/category: P2 / Interaction/accessibility polish. Evidence: QuickBookingBar lines 139, 161, 183, 212; Header line 361; CinemaHall3D lines 137-139. Browser-default menus and inconsistent metadata presentation undermine the cinematic brand. Build one accessible Select/Combobox with selected state, collision-safe popover, Escape/outside-click, focus and reduced-motion support; retain native select on small-screen when preferable. Confidence: High.

### UTE-P2-002 — Near-black surface hierarchy is too compressed

Severity/category: P2 / Visual direction/contrast. Evidence: customer-theme.css lines 4-23 define #09090b, #101014, #17171c and #1e1e25 with low-opacity borders. This can mute posters and reduce layer separation. Adopt the blueprint tokens and test WCAG contrast. Runtime impact is NOT VERIFIED. Confidence: Medium.

### UTE-P2-003 — Motion is present but lacks global choreography

Severity/category: P2 / Motion. CinemaMotion, TrailerModal, Header and HomePage use Framer Motion for local fades/slides, hover tilt and modal transitions, but no route-level transition/shared-element contract is visible in router/layout. Implement 200–400 ms transactional and 400–700 ms editorial transitions while preserving state/scroll. Confidence: Medium-high.

### UTE-P2-004 — Large bundles threaten perceived performance

Build evidence: main JS 1,581.46 kB (457.82 kB gzip), 3D chunk 645.87 kB (161.71 kB gzip). Lazy-load 3D and route pages, use responsive poster images, defer non-critical effects, and measure LCP/INP/CLS on mobile. Confidence: High for payload; metrics not measured.

### UTE-P2-005 — Shared CSS/portal boundary needs regression coverage

Customer theme is scoped to .ute-customer-scope, but redesign modifies shared Header, Footer, App.css, index.css and layouts; hostname-conditional routing can expose admin/staff boundary risk. Smoke-test all three hostnames and snapshot shared primitive styles. Confidence: Medium.

### UTE-CREATIVE-001 — Living Cinema palette

Use restrained per-film ambient color from backdrop, limited to a 6–10% halo and CTA focus ring. Never recolor body text or payment controls; disable on reduced motion/low power.

## Page-by-page assessment

- Home: strongest opportunity for editorial hero and quick booking. Keep poster/title hierarchy, reduce overlay opacity, add one clear primary CTA and a calm now-showing rail.
- Movies/detail: poster cards and trailer affordance are sound; avoid making every card rounded/glowing. Use one featured film with metadata spine and directional showtimes CTA.
- Showtimes/cinemas: transaction-critical. Replace dense filters with date strip + cinema grouping; make empty/error states actionable.
- Booking/checkout: keep stable summary and countdown sticky; use motion only for selection/price feedback. Never reset hold state during transition.
- Auth: split-screen concept is appropriate; API paths for Google/OTP/forgot password exist but runtime and visual choreography are unverified.
- Profile/tickets: ticket divider is a distinctive asset; ensure QR, booking code, venue/time and cancellation policy remain above fold on mobile.

## Quality score

| Area | Score | Rationale |
|---|---:|---|
| UI design | 8/12 | coherent tokens/components, compressed surfaces |
| UX/customer journey | 9/15 | broad route coverage; runtime journey not verified; checkout test gap |
| Cinematic identity | 7/10 | film grain, editorial font, poster language |
| Anti-AI aesthetic | 5/8 | repeated rounded cards/pills remain |
| Animation/creative | 8/15 | Framer Motion present, no global choreography evidence |
| Assets/art direction | 3/5 | purposeful local assets; quality/runtime loading unverified |
| Functional correctness | 9/15 | build pass; 2 booking tests fail; backend not verified |
| Responsive | 2/5 | responsive classes present, no viewport run |
| Performance | 2/5 | large chunks; no field metrics |
| Code quality | 1/4 | lint fails materially |
| Accessibility | 1/3 | labels/errors exist; native controls/focus runtime unverified |
| Security/error handling | 2/3 | friendly error mapping and token interceptor present; live auth not verified |
| Total | 57/100 | conservative, not a visual-runtime approval |

## Connectivity, security and error handling

axiosClient uses VITE_API_URL or /api, injects access tokens, attempts refresh and logs out on failure. This is a sensible boundary. Public tunnel/backend/CORS/401/403/502/MySQL/OAuth remain NOT VERIFIED. CinemaStates.toFriendlyError is a good abstraction; ensure raw messages, endpoint URLs and stack traces never reach customer toast text. No payment was attempted.

## Accessibility/responsive/performance checklist

NOT VERIFIED by browser: keyboard traversal, focus trap, screen reader names, WCAG contrast, 390/360 px overflow, touch target sizing, reduced motion, LCP/CLS/INP/FPS, memory cleanup and WebGL fallback. Source-level positives: labels in checkout/auth, useReducedMotion, role=alert in state/3D components, and onError fallback in MovieCard.

## Conclusion

No screenshot/video artifact was produced because browser automation was unavailable; claiming visual evidence would be misleading. The companion blueprint and fix plan convert verified source findings into implementable work. UTE Cinema has a credible base, but should not be presented as production-ready until P1 checkout/test and lint issues are resolved and a real multi-viewport browser pass is recorded.
