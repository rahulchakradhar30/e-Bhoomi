'use client';

import { useEffect, useState } from 'react';

const DEVTOOLS_WIDTH_THRESHOLD = 220;
const DEVTOOLS_HEIGHT_THRESHOLD = 250;
const DEBUGGER_DELAY_THRESHOLD_MS = 80;

/**
 * Blocks right-click context menu, DevTools/view-source keyboard shortcuts,
 * and detects open Developer Tools on authentication and security verification views
 * without false positives from normal browser toolbars or extensions.
 */
export function useDevToolsProtection(enabled: boolean = true): { devToolsOpen: boolean } {
  const [devToolsOpen, setDevToolsOpen] = useState(false);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    // Unregister any stale service workers on localhost so fresh security bundles always load
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        registrations.forEach((reg) => {
          reg.unregister().catch(() => {});
        });
      }).catch(() => {});
    }

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key?.toUpperCase() || '';
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      // F12
      if (e.key === 'F12' || e.keyCode === 123) {
        e.preventDefault();
        e.stopPropagation();
        setDevToolsOpen(true);
        return;
      }

      // Ctrl+Shift+I / J / C / K / E or Cmd+Option+I / J / C / K / U
      if (
        (ctrlOrMeta && e.shiftKey && ['I', 'J', 'C', 'K', 'E'].includes(key)) ||
        (e.metaKey && e.altKey && ['I', 'J', 'C', 'K', 'U'].includes(key))
      ) {
        e.preventDefault();
        e.stopPropagation();
        setDevToolsOpen(true);
        return;
      }

      // Ctrl+U (View Source) or Ctrl+S (Save Page)
      if (ctrlOrMeta && !e.shiftKey && ['U', 'S'].includes(key)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const detectDocked = (): boolean => {
      const widthDiff = window.outerWidth - window.innerWidth;
      const heightDiff = window.outerHeight - window.innerHeight;
      return (
        widthDiff > DEVTOOLS_WIDTH_THRESHOLD ||
        heightDiff > DEVTOOLS_HEIGHT_THRESHOLD
      );
    };

    const checkDevTools = () => {
      if (detectDocked()) {
        setDevToolsOpen(true);
        return;
      }

      const start = performance.now();
      // eslint-disable-next-line no-debugger
      debugger;
      if (performance.now() - start > DEBUGGER_DELAY_THRESHOLD_MS) {
        setDevToolsOpen(true);
        return;
      }

      setDevToolsOpen(false);
    };

    checkDevTools();
    document.addEventListener('contextmenu', handleContextMenu, { capture: true });
    document.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('resize', checkDevTools);
    const interval = window.setInterval(checkDevTools, 1000);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu, { capture: true });
      document.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('resize', checkDevTools);
      window.clearInterval(interval);
    };
  }, [enabled]);

  return { devToolsOpen };
}
