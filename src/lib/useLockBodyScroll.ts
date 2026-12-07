import { useEffect } from 'react';

/**
 * Locks background page scrolling on both iOS Safari and Android Chrome while a modal is open,
 * preventing mobile scroll-bleed when swiping inside modal lists.
 */
export function useLockBodyScroll(locked: boolean): void {
  useEffect(() => {
    if (!locked || typeof window === 'undefined') return;

    const scrollY = window.scrollY;
    const bodyStyle = document.body.style;
    const prevPosition = bodyStyle.position;
    const prevTop = bodyStyle.top;
    const prevLeft = bodyStyle.left;
    const prevRight = bodyStyle.right;
    const prevWidth = bodyStyle.width;
    const prevOverflow = bodyStyle.overflow;

    bodyStyle.position = 'fixed';
    bodyStyle.top = `-${scrollY}px`;
    bodyStyle.left = '0';
    bodyStyle.right = '0';
    bodyStyle.width = '100%';
    bodyStyle.overflow = 'hidden';

    return () => {
      bodyStyle.position = prevPosition;
      bodyStyle.top = prevTop;
      bodyStyle.left = prevLeft;
      bodyStyle.right = prevRight;
      bodyStyle.width = prevWidth;
      bodyStyle.overflow = prevOverflow;
      window.scrollTo(0, scrollY);
    };
  }, [locked]);
}
