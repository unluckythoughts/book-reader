Launcher icon sources for the Android build (`@capacitor/assets generate --android`, run in CI).
Rendered from `public/icon.svg` (light colors): `icon-only.png` is the full square tile,
`icon-foreground.png` + `icon-background.png` make the adaptive icon (art kept inside the
center safe zone so round/squircle masks don't clip it). Re-render them if the logo changes.
