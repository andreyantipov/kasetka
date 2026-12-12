# Space Mono (native copies)

`app/src/main/res/font/space_mono.ttf` and `space_mono_bold.ttf` are the launcher's font (`@fontsource/space-mono`
5.3.1, latin subset), converted from WOFF to TTF because Android cannot load WOFF. They let the native cards drawn
over games (toasts, the volume card) use the same type as the web UI. Licensed under the SIL Open Font License 1.1
(`OFL.txt`). Regenerate with fontTools: `TTFont("space-mono-latin-400-normal.woff")`, `flavor = None`, `save(...)`.
