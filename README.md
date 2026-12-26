# Four Poses

A vintage photo booth and Story studio in the browser, built with Next.js, React and TypeScript. Add photos (or pose for the camera), and get an Instagram Story, post, wallpaper or printable strip. Photos never leave the device: there is no server and no upload.

## Run it

You need Node.js 20 or newer.

```
npm install
npm run dev
```

Open http://localhost:3000. The camera works on `localhost` and on HTTPS sites.

Other commands:

- `npm run build` makes a static site in `out/` that any static host can serve
- `npm run typecheck` checks types
- `npm run lint` runs oxlint
- `npm test` runs the unit tests in `tests/`

## Features

- 15 templates that lay themselves out again for each size: Story 9:16, portrait 4:5, square 1:1, wallpaper 9:16 and a 2 × 6 inch strip
- Up to 12 photos from the gallery, drag and drop, paste or the booth camera (3 or 5 second countdown, 2 to 4 poses, single retakes)
- Move, pinch, turn and tilt photos, prints, words and stickers; snap guides; undo and redo; hold a photo to swap it with another
- 13 film looks with a strength slider, plus brightness, contrast, warmth, fade, grain, dark corners, light leak and wear
- 24 backgrounds, any colour, colours taken from your photos, or a photo blurred
- 28 drawn stickers and 8 kinds of lettering, all bundled
- Moods, Match my photos, Surprise me, Shuffle, before and after, and several versions of one memory
- PNG or JPEG, a see-through cut-out, a 4 × 6 inch sheet of two strips, and the phone's share menu
- A booth mark on every print (ticket, ink stamp or lit sign) that suits the template, carries the date, and can be moved, swapped or removed
- One draft kept in this browser, which can be continued or deleted

## Structure

```
app/                  page shell, fonts, all styling (globals.css)
components/
  App.tsx             screens, file input, browser Back
  useStudio.ts        all editor state: project, undo, photos, drafts
  Home, Editor, Finish, BoothCamera
  Stage.tsx           the editing canvas and its gestures
  sheets.tsx          the seven tool sheets
  PickedPanel.tsx     controls for whatever is selected
lib/
  types, formats      data shapes and sizes
  templates, films, backgrounds, stickers, text, moods
  project, edit       pure changes to a document
  scene, paint        document to scene to canvas
  export, photos, drafts
tests/                unit tests for lib/
```

## Known limits

- HEIC photos open only in Safari; save them as JPG elsewhere
- A website cannot post to Instagram directly. It opens the phone's share menu, or saves the image for you to post
- The draft lives only in this browser, and the browser may clear it

## Fonts

Bungee, Bricolage Grotesque, Caveat, Special Elite, Limelight, Bodoni Moda, Yellowtail and Homemade Apple, self-hosted in `app/fonts` under the SIL Open Font License or Apache License 2.0.
