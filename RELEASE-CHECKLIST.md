# StateSync release verification

Run `npm run lint`, `npm test`, `npm run build` in client; `npm test` in server. Start backend and production preview. Use a disposable demo dashboard. Do not clear real IndexedDB or localStorage.

## Browser checks
- At 360, 390, 768, 1024 and 1440 CSS pixels, open Home, Editor, Devices, Timeline and Sync Center. Check controls and no clipped content. Console: `document.documentElement.scrollWidth <= innerWidth`.
- Keyboard: Tab to Skip to main content, activate, then navigate controls. Create dialog: Tab/Shift+Tab remain inside, Escape closes when idle. Verify focus visibility and accessible labels.
- Backend outage: stop only backend; reload Home, confirm error and retry. Resume captured local session, edit title, calculator and widget draft. Restore backend, retry list, verify queue drains.
- Offline: capture title, widget selection, workflow step, scroll, calculator and draft; wait for local capture, go offline, reload, verify all. Reconnect and verify sync.
- Cross-device: separate browser profile, restore synced session from Devices. Verify manual conflict review and history preservation. Never use real data for destructive tests.
- Update: build once, open preview, change visible text, rebuild, check update notification; return home via Back, activate, verify local session and new text. Revert test text.
- Lighthouse: DevTools > Lighthouse, mobile and desktop, Navigation, Performance/Accessibility/Best practices/SEO. Run against production preview with backend healthy; record actual scores and investigate failures. Use a clean browser profile for baseline, separate offline test for cached shell.

Targets: performance 90+, accessibility 95+, best practices 95+, SEO 90+. These are goals, not measured scores. Automated unit tests do not replace these browser checks.
