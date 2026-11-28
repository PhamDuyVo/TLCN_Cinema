/**
 * Global Motion System tokens & presets for UTE Cinema Customer Frontend.
 * Aligned with the continuous motion language:
 * - Natural acceleration/deceleration (no linear UI easing)
 * - Interruptible springs for shared layout indicators
 * - Consistent durations across navigation, overlays, and hero choreography
 */

export const MOTION_DURATIONS = {
  buttonPress: 0.1,
  micro: 0.2,
  hover: 0.24,
  navIndicator: 0.42,
  dropdown: 0.28,
  tab: 0.4,
  content: 0.46,
  page: 0.5,
  modal: 0.38,
  drawer: 0.42,
  layoutMorph: 0.58,
  heroSlide: 0.9,
  authMorph: 1.25,
  cinemaPortal: 1.1,
  ticketReveal: 0.95,
};

export const MOTION_EASE = {
  standard: [0.22, 1, 0.36, 1],
  enter: [0.16, 1, 0.3, 1],
  exit: [0.4, 0, 1, 1],
  emphasized: [0.2, 0, 0, 1],
  cinematic: [0.45, 0, 0.15, 1],
};

export const MOTION_SPRING = {
  nav: { type: 'spring', stiffness: 360, damping: 32, mass: 0.9 },
  tab: { type: 'spring', stiffness: 380, damping: 30, mass: 0.85 },
  soft: { type: 'spring', stiffness: 260, damping: 26 },
};
