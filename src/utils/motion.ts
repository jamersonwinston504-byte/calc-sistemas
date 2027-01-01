import type { Transition } from 'motion/react';

/**
 * Presets de movimento tátil (física de mola rápida, inspirada em macOS / M3 Expressive).
 * Rápido e responsivo (~180-240ms) para uso diário em escritório sem sensação de lentidão.
 */
export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 480,
  damping: 36,
  mass: 0.78,
};

export const SPRING_SMOOTH: Transition = {
  type: 'spring',
  stiffness: 340,
  damping: 32,
  mass: 0.88,
};

export const POPOVER_MOTION = {
  initial: { opacity: 0, y: 6, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: 4, scale: 0.97 },
  transition: { duration: 0.16, ease: [0.22, 1, 0.36, 1] as const },
};

export const PAGE_MOTION = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
  transition: { duration: 0.16, ease: [0.22, 1, 0.36, 1] as const },
};

export const FLOATING_BAR_MOTION = {
  initial: { opacity: 0, y: 20, scale: 0.96 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: 16, scale: 0.96 },
  transition: SPRING_SNAPPY,
};
