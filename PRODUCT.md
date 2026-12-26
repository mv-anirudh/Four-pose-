# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Anyone who likes the vintage photo booth look; there is no single main audience. A typical visitor has a few photos on their phone (or takes them with the camera in the app) and wants something booth-styled to keep or post, usually an Instagram Story. Most visits are on a phone.

## Product Purpose

Four Poses turns ordinary photos into Instagram Stories, posts, wallpapers and printable booth strips in the browser. Choose a style, add photos, make it yours, share it. Success is a visitor making something they want to share within 30 seconds, without instructions, signing up or uploading anything.

## Positioning

- **Nothing is uploaded.** All photo processing happens on the device, on `<canvas>`. There is no server, no account and no upload.
- **It feels like a real booth.** The page is the outside of a 1960s booth, the strip drops out of a slot, and the film looks, grain, light leaks and wear imitate real booth prints. There are templates, but it is not a general design tool.
- **Output is ready for Instagram.** Fifteen templates lay themselves out for Story, portrait and square, clear of the parts Instagram covers, plus a share button on phones.
- **Free, with no sign-up**, forced watermark or paywall. A small Four Poses booth mark (ticket, ink stamp or lit sign) is on by default. It has to be nice enough to keep: people can move it, swap it or remove it.

## Operating Context

- Photos come from the file picker, drag and drop, paste, or the in-app camera with a 3 or 5 second countdown.
- The visitor edits on the canvas (move, pinch, tilt, hold to swap, double tap words) and in seven tool sheets: Layout, Photos, Filters, Backdrop, Text, Stickers and Effects.
- Results leave as PNG or JPEG downloads or through the phone's share sheet.

## Capabilities and Constraints

- Next.js static export with no backend; it can be hosted on any static host.
- Up to 12 photos and 6 versions of one memory. One draft is kept in the browser.
- Film effects are computed per pixel, not with `ctx.filter`, so they work in Safari.
- Known limits: HEIC opens only in Safari, a website cannot post to Instagram directly, and the browser may clear the draft.
- Never add network calls that send images off the device.

## Brand Commitments

- Name: Four Poses.
- The 1960s photo booth world described in `CLAUDE.md` (Design section) is binding.
- Voice: sentence case, plain verbs, buttons say what they do ("Save image"), and errors say what happened and how to fix it.

## Evidence on Hand

No testimonials, user numbers, press or reviews exist. Do not invent any.

## Product Principles

1. **Private by construction.** Photos stay on the device; any feature that would need a server is out of scope.
2. **Free and clean.** No ads, accounts, tracking or paywalls, now or later. The one trade is a small booth mark, which people can swap or remove.
3. **Phone first.** Design for a phone in one hand first, then scale up to desktop.
4. **The booth, not an editor.** Controls and motion should feel like using a photo booth, not filling in a form.
5. **What you see is what you download.** The preview and the export are drawn by the same code and must match.

## Accessibility & Inclusion

Keyboard use, screen reader support and colour contrast matter, and the existing reduced-motion support must stay. No formal standard (such as WCAG 2.2 AA) has been chosen yet.
