# UTE Cinema — Design Improvement Blueprint

This blueprint is for Antigravity. It preserves existing APIs, auth/session, booking holds, countdowns, route contracts and admin/staff boundaries.

## Visual direction: Projection House

Move from absolute black to a warm graphite theatre: quiet ivory typography, burgundy velvet accents and a small amber projector glow. Use asymmetry and editorial spacing; reserve rounded corners for controls and tickets, not every section.

### Tokens

    --ute-ink: #17181B;
    --ute-graphite: #23252A;
    --ute-slate: #30343B;
    --ute-ivory: #F5F0E8;
    --ute-warm-muted: #B9B0A4;
    --ute-burgundy: #8E1E32;
    --ute-coral: #C94845;
    --ute-amber: #D6A35D;
    --ute-line: rgba(245,240,232,.14);
    --ute-overlay-hero: linear-gradient(90deg, rgba(15,16,18,.78) 0%, rgba(15,16,18,.42) 55%, rgba(15,16,18,.16) 100%);

Surface hierarchy: ink → graphite (8% lift) → slate (16% lift) → ivory content panel only on editorial/empty-state sections. Text contrast target ≥4.5:1; focus ring #D6A35D, 2px offset.

## Typography and layout

Keep Be Vietnam Pro for UI and Playfair Display only for one editorial headline per viewport. Use clamp(2rem, 4vw, 4.75rem) hero type, 8px spacing grid, 1120px content max-width, and one asymmetric 7/5 feature split per discovery page. Avoid all-caps except compact labels.

## Page recipes

- Home: 68vh hero with readable poster/title, primary Đặt vé and secondary Xem trailer; date strip and horizontal Đang chiếu rail. Quick booking becomes one progressive row desktop and a bottom sheet mobile.
- Movies: editorial featured film followed by 4-column cards desktop / 2-column mobile; filter is a popover with count and clear action.
- Detail: backdrop-to-poster shared element, metadata spine, trailer button, showtime CTA, cast/review only after primary booking action.
- Showtimes: sticky date strip; cinemas as grouped rows with format chips and direct seat CTA. Empty state proposes another date/cinema.
- Booking: 3-step progress (Ghế → Bắp nước → Thanh toán); seat map is calm, high-contrast and keyboard navigable. Summary is sticky desktop, bottom drawer mobile.
- Checkout/success: confirmation CTA text and accessible name are stable; success reveals ticket perforation, QR and add-to-calendar actions without fake printing delay.
- Auth: desktop 46/54 split; register art panel slides 24px and form height morphs; mobile art collapses to 120px atmospheric header.

## Shared Select/Combobox/Popover

Implement one headless primitive with button + listbox, aria-expanded, aria-controls, active descendant, Home/End/Arrow navigation, Escape/outside click, portal and collision-aware positioning. Movie options may show poster + duration; cinemas show district/address; dates show weekday/date; showtimes show time/format. Loading, empty and disabled states are explicit. Keep native select on mobile if it improves OS accessibility.

## Motion system

Motion tokens: micro 160ms; popover 200ms; modal 280ms; standard route 320ms; editorial 520ms. Easing cubic-bezier(.22,1,.36,1); opacity/transform only. prefers-reduced-motion becomes opacity-only ≤120ms.

| Effect | Trigger / component | Start → end | Desktop/mobile | Acceptance |
|---|---|---|---|---|
| Projector reveal | CustomerLayout route change | mask 100% → 0%, opacity .7 → 1 | 360ms / 220ms | no artificial delay; form/hold state preserved |
| Poster handoff | MovieCard → MovieDetail | poster rect → backdrop anchor | 520ms / crossfade 260ms | fallback when target missing |
| Date rail | showtime date selection | indicator position interpolates | 220ms / 180ms | keyboard focus remains |
| Seat feedback | seat button | scale .96 + amber ring → settled | 160ms | no layout shift, announced selection |
| Ticket reveal | BookingSuccessPage | perforation clip + QR fade | 520ms / 320ms | immediate assistive-tech content |
| Auth morph | AuthPages login/register | panel x + form height | 460ms / 300ms | URL, validation and focus preserved |
| Trailer modal | TrailerModal | scale .98/opacity 0 → 1 | 260ms | focus trap, Escape, paused video |

## Signature effects

1. Living Cinema: backdrop-derived amber/burgundy halo limited to decorative layers.
2. Cut to Showtimes: directional wipe from poster edge into showtime list.
3. Ticket Reveal: perforation/QR reveal on success with no fake wait.
4. Projector Focus: one subtle spotlight follows focused CTA, disabled for reduced motion.

## Asset plan

| Asset | Location | Direction / spec |
|---|---|---|
| Auth backdrop | public/images/auth-cinema-backdrop.jpg | warm projector beam, empty seats, 16:10, WebP ≤250 kB |
| Concession banner | public/images/concession-combo-banner.jpg | tactile popcorn/amber, 3:1 crop, WebP ≤180 kB |
| Cinema editorial | public/images/cinema-hall-editorial.jpg | real architectural texture, no fake venue claim, 3:2 |
| Empty/error/404 | public/images/ | line illustrations in ivory/amber, SVG, no sparkle clichés |

Prompt template: editorial cinema foyer at dusk, warm tungsten projector spill, charcoal and muted burgundy palette, tactile film grain, no logos, no readable text, realistic architectural photography, requested aspect ratio.

## Responsive/accessibility/performance constraints

390/360 px: no horizontal overflow; touch targets ≥44px; summary becomes bottom sheet; date rail scrolls with visible focus. Keep semantic headings/labels, role=alert for errors, focus trap for modal, visible 2px focus, and reduced-motion fallback. Lazy-load Three.js and trailer, route-split customer pages, use responsive images, clean Motion/Scroll observers, and budget initial JS ≤350 kB gzip for discovery routes.

## Acceptance checklist

- No native browser-blue menu remains in branded desktop flows.
- Checkout CTA has stable visible/accessibility name and both payment smoke tests pass.
- npm run lint, build and all tests pass.
- Six required viewports captured with console/network clean.
- Reduced-motion and keyboard passes recorded.
- Admin/staff host smoke tests show no customer CSS leakage.
