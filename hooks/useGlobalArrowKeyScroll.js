import { useEffect } from 'react';
import { Platform } from 'react-native';

// useGlobalArrowKeyScroll — web only. Lets ArrowUp/ArrowDown scroll whatever
// scrollable container is relevant on screen, without every screen needing
// its own keyboard handling. Mount this once near the app root.
//
// Resolution order for "which container to scroll":
//   1. Walk up from document.activeElement (covers the case where the user
//      just clicked/tabbed into a list, card, or modal).
//   2. Fall back to whatever is at the visual center of the viewport (covers
//      the case where nothing is focused yet).
// The first ancestor with real vertical overflow (scrollHeight > clientHeight
// and overflowY auto/scroll) wins. Arrow keys are left alone entirely when
// focus is inside a text input, textarea, select, or contenteditable element,
// so typing and native cursor movement are unaffected.

const SCROLL_STEP = 60;

const isTypingTarget = (el) => {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  return false;
};

const findScrollableAncestor = (el) => {
  let node = el;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
};

const resolveScrollTarget = () => {
  const active = document.activeElement;
  if (active && active !== document.body) {
    const fromActive = findScrollableAncestor(active);
    if (fromActive) return fromActive;
  }
  const centerEl = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
  if (centerEl) {
    const fromCenter = findScrollableAncestor(centerEl);
    if (fromCenter) return fromCenter;
  }
  return null;
};

export const useGlobalArrowKeyScroll = () => {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    const handleKeyDown = (event) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      if (isTypingTarget(event.target)) return;

      const target = resolveScrollTarget();
      if (!target) return;

      target.scrollTop += event.key === 'ArrowDown' ? SCROLL_STEP : -SCROLL_STEP;
      event.preventDefault();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);
};

export default useGlobalArrowKeyScroll;
