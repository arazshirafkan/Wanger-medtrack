# Accessibility Audit — Not Yet Approved

The current UI includes a Persian RTL document direction, semantic navigation and main landmarks, explicit form labels, visible keyboard focus, a skip link, reduced-motion support, and status/error announcements.

This is not a WCAG conformance claim. Complete and record the following before public launch.

## Manual test matrix
- [ ] Keyboard-only navigation through every navigation item, form, modal/confirmation, and action.
- [ ] Focus order matches visual and reading order.
- [ ] Focus is never hidden behind sticky headers or side navigation.
- [ ] All interactive controls have accessible names.
- [ ] Screen reader announces page title, navigation state, form errors, loading, and successful actions.
- [ ] Contrast meets WCAG 2.2 AA for body text, labels, disabled controls, focus indicators, and charts.
- [ ] Text zoom to 200% without loss of content or horizontal scrolling.
- [ ] Reflow at 320 CSS pixels.
- [ ] Touch targets meet minimum target-size guidance.
- [ ] Reduced-motion preference is respected.
- [ ] RTL reading order and punctuation are correct in Persian.
- [ ] File upload and date/time controls are usable with assistive technology.

## Automated checks
- [ ] Add axe-core or equivalent automated browser checks.
- [ ] Test Chrome, Firefox, Safari, iOS Safari, and Android Chrome.
- [ ] Test at least one screen reader on desktop and one on mobile.

## Known limitation
The current product UI is Persian-first. Full English localization and language-switching are not implemented. Accessibility approval remains blocked until the above checks are completed and evidence is attached.
