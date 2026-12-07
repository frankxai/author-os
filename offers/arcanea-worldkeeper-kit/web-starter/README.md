# Cinematic Web Starter

Self-contained static showcase + world-atlas viewer plus a Next.js App Router reference component adapted from the `arcanea-academy`, `vibeclubs`, and `creator-launch-os` design tokens.

## Static Offline Preview (Zero Dependencies)

Open `web-starter/index.html` directly in any browser (`file://`) or serve locally with Python:

```bash
python -m http.server 8080 --directory offers/arcanea-worldkeeper-kit/web-starter
```

Features included:
- **Ten Gates & Solfeggio Atlas** (`174 Hz`–`1111 Hz`) with element filtering and keyboard-accessible inspector
- **World Mode Switcher** (`Arcanea Canon Reference` vs. `Creator-Owned World Mode`)
- **Platform AI-Disclosure Preview** (KDP, Steamworks, itch.io, dated `2026-12-07`, marked *"Editorial tooling — not legal advice"*)
- **Accessibility & Print:** Skip link, WAI-ARIA tabs with `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard navigation, light/dark theme toggle, `@media (prefers-reduced-motion: reduce)`, and `@media print` support.

## Next.js Reference Component

Copy `web-starter/nextjs-reference/world-tokens.css` and `web-starter/nextjs-reference/WorldAtlasShowcase.tsx` into your Next.js App Router project (`app/`) to render the Worldkeeper atlas inside a React Server/Client boundary.
