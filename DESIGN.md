---
name: Look Here
description: A paused page lit by its own colours, with frosted glass controls and yellow pins.
colors:
  marker-yellow: "#ffd400"
  marker-edge: "#14181c"
  ink-light: "#14181c"
  ink-dark: "#f4f6f8"
  muted-light: "#3f474f"
  muted-dark: "#c9d1d8"
  glass-light: "#f6f8faa8"
  glass-dark: "#1a2129a3"
  solid-light: "#f3f5f7"
  solid-dark: "#20272e"
  error-light: "#861108"
  error-dark: "#ffc2b8"
typography:
  title:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.2
rounded:
  pin: "8px"
  control: "9px"
  bar: "14px"
  panel: "16px"
spacing:
  tight: "6px"
  control: "10px"
  panel: "12px"
components:
  button-primary:
    backgroundColor: "{colors.ink-light}"
    rounded: "{rounded.control}"
    height: "32px"
  pin:
    backgroundColor: "{colors.marker-yellow}"
    textColor: "{colors.marker-edge}"
    rounded: "{rounded.pin}"
    size: "28px"
---

# Design System: Look Here

## Overview

**Creative North Star: "Freeze frame"**

Like a match replay. The page is held still, its own blurred colours fill the space around it, and the
one thing being discussed is lit while the rest dims.

## Colors

The tool has no colour of its own except yellow, which means "a note is here" and nothing else.

- **Marker Yellow** (#ffd400): pins, the chosen outline, the hover outline, keyboard letters.
- **Marker Edge** (#14181c): always drawn around the yellow, so it shows on pale pages.
- Drawn boxes and arrows are dark with a white edge, so they never look like the chosen outline.

**The One Yellow Rule.** Never use yellow for a button, a status or decoration.

**Color themes.** Graphite is the default. Sky, Mint, Iris and Rose each pair an accent (`--h`) with a neighbouring tint for the glass (`--g`), so the two melt together. The glass tint stays faint and lightness is fixed, so text stays readable on any page, light or dark. The frosted glass never changes, and yellow is never a theme.

## Typography

Archivo at 112% width for everything. Archivo numerals carry the pins. Text in the note is 16px.

## Layout

The picture of the page keeps 12px from the edge. Controls sit below it, notes to its right. Below 560px
the note becomes a sheet at the bottom and the controls step aside while it is open.

## Elevation & Depth

| Level | Surface |
|---|---|
| 0 | The page's own colours, blurred 52px and dimmed |
| 1 | The paused page, with a soft shadow |
| 2 | Glass: controls and message |
| 3 | Glass with a deeper shadow: note and notes drawer |

**The Readable Glass Rule.** The blur also pulls what is behind towards mid-tones before the tint goes on.
That is what keeps text readable over pure black, pure white or stripes. Never remove it to make the glass
clearer.

Where blur is unsupported, or the person asks for less transparency or more contrast, glass becomes solid.

## Shapes

Saved pins are 28px rounded squares; the open one is 38px. Panels 16px, bars 14px, controls 9px.

## Components

- **Note box:** the question, then one writing area holding the words and their tags, then Save alone. Tags describe the note, so they never share a row with a button. Anything used rarely goes in its ⋯ menu. Undo and redo appear once something is drawn.
- **Menus:** one shared menu in the browser's top layer, so no panel can cut it off. It opens upwards when there is no room below.
- **Buttons:** filled ink for the one main action, outlined for secondary, plain for tools.
- **Icons:** an icon stands alone only when its meaning is universal (folder, copy, eye, close). The main action always keeps its words. Every icon-only button shows its name on hover and keyboard focus.
- **Selected:** a translucent ink tint. Its text is always full-strength ink.
- **Unfinished note:** the pin inverts, with a dashed yellow edge.
- **Motion:** the page settles back in 320ms as its colours bloom behind it. Surfaces ease in over 260ms from where they belong and leave in 160ms. The drawer slides its full width without fading, 300ms in and 200ms out. After a key press nothing travels; only a 100ms fade remains. With reduced motion on, surfaces fade and nothing travels. Curves are shared: `--ease`, `--out`, `--slide`. The drawer is as tall as its content, up to the window's height.
- **Blue** marks the box that shows where a close-up sits on the whole screen. Yellow stays for the problem itself.

## Do's and Don'ts

- Do let the page supply the colour.
- Do give every mark both a light and a dark edge somewhere.
- Don't put glass in the report. It is a document: white paper, dark text.
- Don't put muted or error text on a selected control. It is too faint there.
