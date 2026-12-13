# AYANEO Pocket Micro

What this device is, how kasetka is set up on it, and the UX decisions made from using it. Read this before
changing the UI for this device; add to it when a decision is made. (No personal data here: the repo is public.)

## Device

- 3.5" 960×640 IPS (3:2), landscape only; the UI is designed at exactly 960×640.
- MediaTek Helio G99 (MT6789), Android 13, stock firmware + Magisk (root).
- Systems: GB, GBC, GBA (mGBA), PS1 (PCSX ReARMed, no BIOS), Mega Drive (Genesis Plus GX) in RetroArch;
  cores live in /data/data/com.retroarch.aarch64/cores (owner = RetroArch's uid, its SELinux context).
  Only legal ROMs: homebrew whose authors give it away, or dumps of the user's own cartridges.
- Input: D-pad, A B X Y, L1 R1, L2 R2 (digital), Start (☰), Select (⧉), one analog stick, touch screen.
  Pad shows up as "Microsoft X-Box 360 pad". The maker's own keys come from `gpio_keys`
  (`/system/usr/keylayout/Vendor_0001_Product_0001.kl`: AYA_A, AYA_B, AYA_C, AYA_LC, AYA_RC, key codes past
  Android's own 310); kasetka's `KeyService` takes them in every app.
- Stock UI that kasetka replaces: `com.ayaneo.home` and `com.ayaneo.gamelauncher` (disabled by the profile),
  `com.ayaneo.gamewindow` (the AYA-button overlay; it re-enabled its service at boot, so it is disabled too).
  The gamepad is a USB device on the internal port, which boots as a device port; gamewindow switched it to host
  at boot (`echo 1 > /sys/devices/platform/soc/soc:extcon_usb/manual_switch`). With gamewindow disabled the pad
  was gone after a reboot (found 2026-12-12), so the `kasetka-shell` module's service.sh does it now (module v2).

## kasetka's mode here

kasetka runs as a **privileged system app** on this device (the `kasetka-system` Magisk module puts its APK in
`/system/priv-app`, systemless, and allow-lists REAL_GET_TASKS — this device enforces the allow-list, so keep it in
step with the manifest or it will not boot). So "open apps" are exact: an app that quits itself drops off at once.
The code works as a regular app too (open = what kasetka started); the menu's Device section shows the mode, and
extensions declare what they need with `requires`.

## Quirks

- **DuraSpeed** (MediaTek) kills the launcher's WebView when the screen goes off → black screen until reboot.
  The profile turns it off.
- Wi-Fi sleeps with the screen unless `wifi_sleep_policy=2` (adb over Wi-Fi dies).
- Building a PMREM environment per 3D card stalls 100–400 ms on this GPU: share one per renderer.
- `screenrecord` starts late (~0.5 s): the first press looks lost in recordings but is not.

- Nothing of Android on screen, only kasetka or the running game: the `kasetka-shell` Magisk module
  (`magisk/`) sets `qemu.hw.mainkeys=1` (no navigation bar), and at boot switches to three-button navigation (so no
  edge/bottom swipe gestures) and turns off the shade, status icons and the recents screen (a stray recents key showed Android's
  "No recent items"), and gives the status bar zero height (fabricated overlays on `android:dimen/status_bar_height_*`)
  so a swipe from the top shows nothing, not even an empty strip. Leaving a game: hardware Back or AYA. Never test-launch games on the device while the user is using it.

## UX decisions (from use on the device)

Layout grid (`apps/web/src/app/index.css`): 24px top bar, 12px edge gap, 20px rows. The platform row sits
12px under the bar; the footer hints mirror it 12px above the bottom edge; the same pill style and height top and bottom.

- Top bar: thin (24px), dark, square, no blur. Logo, shelf tabs (accent underline), battery + clock on the right.
  No L/R hints in it (L1/R1 still switch shelves; the tabs are visible and tappable). Clock without date.
- Platform filter (All / APP / GB / …) belongs to Games, as a row of light pills under the bar, not in a menu.
  D-pad ↑↓ (and L2/R2) step through it; the hint is a D-pad icon whose pressed arm moves.
- Footer: light floating pills (☰ Menu, Y Options … ⧉ Reload), never a dark strip.
- Menus: no empty gutter on the left (a check mark goes on the right); text lines up with the title.
- Open apps: a ▶ badge on the app and on the ROM running in an emulator, a Running chip after All, Stop in the
  item's options. Exact here (system app); no root — the user does not want kasetka to have root.
- Every list wraps around (carousel, filters, menus).
- Favorites are gold metal cartridges (a "special" finish), not just a badge; unfavoriting restores the plastic.
- Favorites are a ★ filter chip, first after All (from All, one press down), on whatever shelf holds them — not a
  tab of their own. Apps and System are one Apps tab: the split was not useful (2026-12-12).
- Bar: Games, Apps, Store, Settings. Store (core.store) lists what kasetka's store sells — homebrew games and
  Android apps — in their systems' media, filters by system and Free; A opens a listing (Get says sales are not
  open yet). The catalog's address is only on the device (/sdcard/kasetka/store.json), not in this repo.
  Set up 2026-12-13: store.json points at the store's prod Worker (workers.dev), deployed from the private infra repo.
  The Store is a screen of its own (front page, genres, search, game pages); Get downloads into the console's ROM
  folder (core.roms/install), so store games sit with the rest in Games. store.json is now `{ "api": "https://…/" }`.
  Android games (platform "android") are APKs: Get installs through Android's installer, which asks to confirm and,
  the first time, to allow kasetka to install apps (REQUEST_INSTALL_PACKAGES; not privileged, so the privapp allowlist
  is unchanged). A game on the device gets Play, Show in Games and Delete (ROM file removed, saves kept; an app
  uninstalled after Android's confirmation). L1/R1 tapped step genres; held, they switch tabs, as on the home screen.
  The ROMs that came preloaded were removed on 2026-12-13; the store's catalog has the ones that may be passed on.
- Animations: cards glide when browsing; on filter/shelf change leaving cards fall (accelerating, out past the
  bottom edge — never easing to a stop in view) and new ones arrive from above.
- Idle show-off: after ~1 s in focus the item moves on its own, per media (`idle` in the platform's media):
  cartridges hover and sway, Android cards turn all the way round now and then, disc cases rock.
  Switching must not stall (measure the worst frame on the device, not on desktop).
- AYA over a game opens kasetka's in-game menu, laid out like the Steam Deck's quick access panel: the game stays
  on screen (a picture taken at the press, dimmed — this device cannot blur other windows) and one glass column
  on the right holds everything, in the order you move through it: the game's icon and title; a row of tiles with
  **kasetka first (its logo, not a word)**, Resume (focused, so A goes back), Capture, Close; the other open apps;
  volume and brightness at the bottom. ▲▼ through the column, ◀▶ within the tiles or a slider, X closes an app,
  B/AYA back to the game. (A first try spread things over the screen like a pause screen: rejected as messy.)
  Designed for the WebView's real viewport here: 640×427 CSS px (density 1.5) — check layouts at that size.
  Smoothness (it stuttered): the native side does all the motion — the game picture is blurred natively (shrink to
  1/12 and stretch back, darkened, off the main thread; no image crosses into the page), the window fades and the
  page slides in on the render thread, and only after the WebView reports its fresh frame drawn
  (postVisualStateCallback). The window is added once and then only hidden (GONE, not touchable): re-adding it
  made the page take ~0.6 s to draw. No CSS filter or backdrop-filter animations — they stutter on this GPU.
  Every way out (actions, B, tapping the game, AYA) goes through one native dismiss. Bridge methods must be called
  on their object (`api.resume()`), never passed bare (`leave(api.resume)` throws "Illegal invocation" in a
  WebView) — that was why some actions did not close the menu. Icons are Phosphor (SDK `Icon`).
  Check it without a game: `am broadcast -a app.kasetka.MENU --es pkg <package>` (adb only). Only press keys after
  checking the menu is open — presses that land on the launcher start games.
- Starting something already open switches back to it (a ROM open in its emulator resumes, apps come back
  where they were) instead of starting it over. In kasetka, AYA opens kasetka's own menu.
- kasetka is the only shell: no AYANEO launcher or overlay, no Android bars, shade or swipe gestures; the AYA
  button opens kasetka's menu from any app.
- Light touches over heavy ones: when asked for symmetry or alignment, change that only — don't restyle.
- Spacing comes from the layout grid tokens, never from numbers picked by eye.

- Battery, as handhelds do it: the top-bar gauge turns amber at 20% and under, red at 10% and under, green with a
  bolt while charging; the number stays exact. Notifications: "Battery low" at 20% and again at 10%, "Battery
  critically low" at 5% (each once per discharge), "Charging" when plugged in, "Fully charged" at 100%. Android's
  own warnings never show here (notification alerts are disabled), so kasetka gives them: the launcher as toasts
  under the filter row while it is on screen, KeyService as the same toast drawn over the game otherwise — never
  both (MainActivity.onScreen decides). Test with `dumpsys battery unplug; dumpsys battery set level 4`, then
  `dumpsys battery reset`. The over-game toast alone, without a game: `am broadcast -a app.kasetka.TOAST --es title
  … --es text … --es tone critical` (accepted only from adb's shell).
- Notifications in general are one component (core-ui Notice, bound to /notices): up to three stacked, each with a
  tone (info, good, warn, critical) and leaving by itself; a critical one has a red edge and stays 6 s.
- The clock is 24-hour as 00:57, not 24:57 (hourCycle h23; hour12:false gives 24 here).

- Shoulders: L1/R1 tap steps the sub-category (the filter row), L1/R1 held ~0.45 s steps the category (Games /
  Apps / System); L2/R2 step the category at once, for when that is learned. Switching categories on every tap
  was too jumpy. A tap is sent on release, so tap and hold never both fire. How it is taught, without a tutorial:
  - after 150 ms an accent bar starts filling under the category a hold would open, and that tab brightens; when
    full it switches (release early and the bar drops back, the tap happens instead);
  - a step pops the new chip / tab; a step with nowhere to go shakes the row;
  - vibration (the device's predefined effects; it has TICK, CLICK, HEAVY_CLICK, DOUBLE_CLICK, no amplitude):
    TICK for a filter, HEAVY_CLICK for a category (the "hold counted" signal), DOUBLE_CLICK for a wrap or a
    bump. Off with Android's touch feedback setting;
  - when R1 has nothing to step (a category without filters) or wraps, a toast says "Hold R1 to switch
    category" — at most three times ever (localStorage kasetka.hints). The hint text lives in the layout spec.
  No permanent L/R hints in the top bar (removed earlier on purpose).

- An open app is shown the same way on every kind of media, not drawn onto each label (a ▶ badge on the label
  looked bad and had to fit every shape): the title pill says what A will do — "● RESUME Fallout 2" — and the
  Running filter lists them. Data: MarkStyle.verb on the ▶ mark. (A green halo behind the card was tried and
  dropped: a muddy blob, worse with gold finishes, and it lagged behind a moving card.)
- Holding a shoulder shows only the category bar filling; it no longer rings the next filter chip first (that
  read as "about to switch the sub-category" while the intent was the category).

- The carousel is a ring (3+ items): past the last item comes the first, and each card sits at its shortest
  distance from the focus, so jumping from the very beginning to the very end is an ordinary one-card step (the
  last item slides in from the left) instead of a sweep across the whole row. In a short row a card crossing the
  seam comes in from beyond its new side, like a card entering the row, rather than flying across the
  focus. Only a step within the same row counts as crossing the seam: when the row changes (a filter), staying
  cards glide to their new places (the first version shrank them to nothing on every filter switch).
- Frame rate: browsing measured 58–60 fps with a 2–4 frame hitch about once a second, from painting each card's
  label as it entered the drawn window; painted labels are now kept (LRU of 48) and the label font read once.
  Measure with logcat `BufferQueueProducer: [app.kasetka/...MainActivity] ... fps=` while stepping — and only
  when kasetka is in front (check topResumedActivity first: key presses go to whatever app is in front).

- Volume is kasetka's, not Android's panel: KeyService takes the volume keys (press and auto-repeat), steps the
  media volume itself without system UI, and shows a small card at the top centre — Phosphor speaker icon (vector
  drawables from the same icon set as the web UI), a bar that glides to the level, the number — fading after
  1.4 s. The in-game menu's slider follows. Without the service running, the keys fall back to Android.
  Physical volume keys do reach the service (logged `volume key 24`); keys injected with `input keyevent` do
  not, so they still open Android's panel — test it with the real buttons.

- One look for every surface: the in-game menu used to have its own colors, focus style (white) and system
  monospace; it is now built from the SDK's base components (Surface, ListRow, Tile, Slider, ButtonHint…) with
  the launcher's palette and tokens, so it matches the launcher's menus (accent focus, Space Mono, same section
  labels and footer hints). The native cards over games (toasts, volume) get the same palette and tokens from the
  launcher (KasetkaNative.setTheme → SharedPreferences) and use Space Mono bundled as TTF.
- The two bottom AYA buttons both report the same key code (754, AYA_B in the keylayout) — so far they cannot be
  told apart; to be confirmed by pressing only the right one.

- Android apps are tagged "Android" (was "APP") in filters and on their cards.
- "Running" is exact here (kasetka has REAL_GET_TASKS as a system app): a task whose process is gone is not
  running. Fallout 2 (the CE fork) left in the background gets killed by Android for excessive CPU use
  (`dumpsys activity exit-info`: reason 9 EXCESSIVE RESOURCE USAGE, subreason 7 EXCESSIVE CPU) — its game loop
  keeps running while paused; the fix belongs in the fork (sleep while in the background), not in kasetka.

- Settings live in kasetka (a Settings tab, extension core.settings), not Android's settings app: Bluetooth
  (switch, search, pair — confirmed by kasetka, no system dialog — connect, disconnect, forget) and Wi-Fi
  (switch, networks, join with a gamepad on-screen keyboard, forget). Native side: Connectivity.kt; the web reads
  /bluetooth and /wifi and acts through the Radios capability.
  Device setup this needs (done 2026-12-12): the kasetka-system module's allow-list gained BLUETOOTH_PRIVILEGED
  (module v2; pushed into /data/adb/modules/kasetka-system and checked byte for byte — the device enforces the
  list and will not boot with a privileged permission missing from it; old list kept in /data/local/tmp/pk.bak);
  runtime grants `pm grant app.kasetka android.permission.{BLUETOOTH_CONNECT,BLUETOOTH_SCAN,ACCESS_FINE_LOCATION}`
  (Wi-Fi networks need location on, which it is). BLUETOOTH_PRIVILEGED also needed the module's own copy of the APK
  replaced with the new build (an updated system app gets only the privileged permissions its system copy asks
  for; old copy kept in /data/local/tmp/Kasetka.apk.bak), then a reboot: now `granted=true`, connecting works.

## Working on this device

- The user holds and uses the device. Don't launch games or apps on it to test (agents included); install the
  launcher and check the screen with `screencap`, nothing more, unless asked.
- Every decision about this device's UI or setup goes into this file in the same change.

## Open


- AYA button → in-game menu: built, not yet tried on the hardware (needs a game running).
- Fallout 2 (fallout2-ce fork): the cursor/touch work stopped halfway; the build on the device may be an
  intermediate one with a cropped picture.
