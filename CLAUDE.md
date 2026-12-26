# Four Poses

Vintage photo booth and Instagram Story studio, phone first. Next.js (App Router) + React + TypeScript, static export, no backend. All photo processing happens in the browser on `<canvas>`.

## Commands

- `npm run dev` start the dev server at http://localhost:3000
- `npm run typecheck` type-check (run after every change)
- `npm run lint` and `npm test` lint and unit tests (`tests/`)
- `npm run build` static export to `out/` (run before calling work done)

## Architecture

- **Doc → Scene → canvas.** A `Doc` (`lib/types.ts`) is what the person edits. `buildScene(doc)` (`lib/scene.ts`) runs the template, applies their edits and adds their stickers and text. `paintScene()` (`lib/paint.ts`) draws the result. The editor, thumbnails, preview and every export go through it, so the preview matches the file. Never add a look that exists only in CSS.
- `components/useStudio.ts` owns all editor state: the project (versions of one memory), undo history, loaded photos and the draft. `components/App.tsx` owns which screen is showing, the file input and browser history. Other components stay presentational.
- When touching `history.pushState` or `replaceState`, spread `history.state`. Next.js reloads the page on Back if its own fields are missing.
- `lib/project.ts` and `lib/edit.ts` are pure functions that return a new `Doc`. A change with a tag folds into the previous one, so a drag, slider or typing run is one undo; `settle()` ends it.
- Moves are stored per template and size (`template/format/id`); styles, words and hidden items per template. Crops are stored by photo, so shuffling keeps them.
- A template is one entry in `lib/templates.ts` plus its key in `lib/types.ts`. It draws on a virtual page (940 × 1310, or 1000 × 1000 when square) that is fitted into the size's safe area from `lib/formats.ts`. Films, backgrounds, stickers, fonts and moods work the same way: one entry in their own file.
- `grade()` (`lib/films.ts`) develops a whole photo once per look, and its result does not depend on size. Grain, vignette, leaks and wear are drawn in scene units.
- Memory: a photo is kept as a JPEG blob (2400 px at most) and two small canvases. `lib/export.ts` opens full photos one at a time and releases them.
- `components/Stage.tsx` holds the gestures: drag, pinch and twist, hold to swap (380 ms), double tap to edit words. Only the canvas blocks page scrolling. Every edit has a keyboard path through the invisible `.el-key` buttons; keep that when adding interactions.
- Saving: in app browsers (`lib/inapp.ts`) a download link does nothing, so the finish screen shows the image as a data link to press and hold. Elsewhere it is an `<a download>`, plus the share menu where files can be shared.
- Drafts (`lib/drafts.ts`) live in IndexedDB on the device. Sample photos are not saved.
- Fonts are self-hosted in `app/fonts`; the page makes no third-party requests.
- The page height is `--vh`, set from `visualViewport`, so the keyboard shrinks the layout. Text fields stay at 16px or iPhones zoom in.

## Conventions

- Strict TypeScript, no `any`.
- Plain CSS in `app/globals.css` with tokens in `:root` (`--enamel`, `--paper`, `--curtain`, `--lamp`, `--ink`). No Tailwind or UI library.
- Film colour is done per pixel in `grade()`, not with `ctx.filter`, because Safari support for `ctx.filter` is unreliable.
- Photos are never uploaded anywhere. Do not add network calls that send images off the device.
- UI copy: sentence case, plain verbs, buttons say what they do ("Save image"). Errors say what happened and how to fix it.
- Respect `prefers-reduced-motion`; the print coming out of the slot is the only decorative motion.

## Design

The page is the outside of a 1960s photo booth: enamel green body, curtain-red lit sign, amber lamp lettering (Bungee), ivory control plate. Bungee is for the sign only, Bricolage Grotesque for all interface text. The other faces in `lib/text.ts` appear only on the prints and in the lettering picker. Keep new UI inside this palette and type set.

## Ideas not built yet

- HEIC conversion in the browser
- More than one saved draft
- Short video or animated Story export
