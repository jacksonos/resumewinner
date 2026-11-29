---
name: Career Vault
description: A local file of confirmed career facts that produces an honest, offer-specific resume.
colors:
  concrete: "#e7eaee"
  paper: "#f8f9f7"
  paper-2: "#eef1f3"
  ink-shell: "#10151c"
  shell-line: "#2b3543"
  shell-text: "#e9edf2"
  shell-muted: "#9aa6b6"
  graphite: "#12161c"
  pencil: "#596270"
  rule: "#c6ccd4"
  rule-soft: "#dde1e6"
  marker: "#c9f24b"
  marker-hover: "#b6e334"
  marker-ink: "#12161c"
  marker-wash: "#edf7d2"
  confirmed-ink: "#176b47"
  confirmed-wash: "#d9efe3"
  unverified-ink: "#855600"
  unverified-wash: "#f8e8c4"
  gap-ink: "#a32e25"
  gap-wash: "#f8dcd8"
typography:
  display:
    fontFamily: "Geist, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "clamp(2.25rem, 6vw, 3.5rem)"
    fontWeight: 700
    lineHeight: 1.04
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 700
    lineHeight: 1.2
  body:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  machine:
    fontFamily: "Geist Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "0.75rem"
    fontWeight: 700
    letterSpacing: "0.04em"
  stat:
    fontFamily: "Geist Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "clamp(4rem, 11vw, 5.5rem)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.06em"
rounded:
  sm: "2px"
  md: "4px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
  "6": "32px"
  "7": "48px"
components:
  button-primary:
    backgroundColor: "{colors.marker}"
    textColor: "{colors.marker-ink}"
    rounded: "{rounded.sm}"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.graphite}"
    rounded: "{rounded.sm}"
    height: "44px"
  chip-confirmed:
    backgroundColor: "{colors.confirmed-wash}"
    textColor: "{colors.confirmed-ink}"
    rounded: "{rounded.sm}"
  chip-unverified:
    backgroundColor: "{colors.unverified-wash}"
    textColor: "{colors.unverified-ink}"
    rounded: "{rounded.sm}"
  chip-gap:
    backgroundColor: "{colors.gap-wash}"
    textColor: "{colors.gap-ink}"
    rounded: "{rounded.sm}"
  card:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.md}"
    padding: "24px"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.graphite}"
    rounded: "{rounded.sm}"
    height: "44px"
---

# Design System: Career Vault

## Overview

**Creative North Star: "The Marked Copy"**

Career Vault is a working file that has been marked up for review, not a dashboard and not an account book. A dark ink shell holds navigation; below it, a cool concrete ground carries paper surfaces with hairline rules. One acid marker means the next action, the current location, or a measured value. Every fact state is a square mono stamp, and every piece of evidence carries the machine id that produced it. The page has no illustration: the evidence is the material.

The interface is built to be read in a hurry and defended line by line. Display type is large, tight and restrained to one face; machine values (ids, counts, dates, stamps, scores) use the mono face and tabular numerals. Rows are 44px tall, the rhythm is 8px, and the measure stops near 68ch. A fine 32px grid on the page ground is the only texture.

**Key Characteristics:**
- One acid marker, used for action, location and measurement; never for a fact state.
- Square corners, full hairline borders, one soft shadow token. No pills, no one-sided accent bars.
- Status is a mono stamp with a word: confirmed, unverified, gap.
- Dark header in both schemes; light and dark body schemes ship together.
- Home is a numbered flow rail, not a grid of identical cards.
- Content lives in a 960px column; the interview narrows to 680px.

## Colors

### Shell
- **Ink Shell** (#10151c): header and skip link in both schemes. It makes the product read as a working instrument before the content does.
- **Shell Line** (#2b3543): dividers inside the shell and the language toggle border.
- **Shell Text / Shell Muted** (#e9edf2 / #9aa6b6): nav and brand. The current route and the brand mark use Marker.

### Ground and surfaces
- **Concrete** (#e7eaee): page ground with a 32px hairline grid. The only large field.
- **Paper / Paper 2** (#f8f9f7 / #eef1f3): surfaces and secondary fills.
- **Graphite / Pencil** (#12161c / #596270): text and captions.
- **Rule / Rule Soft** (#c6ccd4 / #dde1e6): every border and row divider.

### Marker
- **Marker** (#c9f24b): primary buttons, current nav underline, the score fill, the evidence notch and the one animated trace. It never signals a fact state.
- **Marker Hover** (#b6e334): hover of the same marker and nothing else.
- **Marker Wash** (#edf7d2): tint behind the active flow step and the info note.

### Status
Three stamp pairs, used identically in chips and callouts, always with the word:
- **Confirmed** #176b47 on #d9efe3.
- **Unverified** #855600 on #f8e8c4.
- **Gap** #a32e25 on #f8dcd8.

### Named Rules
**The Marker Rule.** There is one acid marker. It marks an action, a location or a measured value. Status colours never borrow it and it never stands in for a status.

**The Stamp Rule.** A state is a square mono stamp with a word and a hairline border of its own hue. Colour alone is never the message; pills and circles are not states.

**The Two-Scheme Rule.** Light and dark ship together. In dark mode the shell darkens to #080c11, concrete becomes #0b0f14, paper becomes #141a22, and each status pair flips to a light foreground on a dark tint. A token that exists in one scheme only is a bug.

## Typography

**Display and body:** Geist, self-hosted through `next/font`, with system fallbacks.
**Machine:** Geist Mono for ids, counts, dates, stamps, nav labels and the score.

Hierarchy comes from scale, weight and colour: display clamps to 3.5rem with -0.03em tracking; headlines are 1.5rem; body is 1rem at 1.55 leading. The score is the only shouting numeral and stops at 5.5rem.

### Named Rules
**The Two Voices Rule.** Geist speaks to the person; mono speaks for the machine. Mono is never used as a "technical" costume, only for values that are actually machine values.

**The Stamp-Case Rule.** Product copy stays in sentence case. Mono stamps and nav labels are uppercase because they are machine labels, not prose.

## Layout

A 960px centred column with 40px top and 80px bottom padding; mobile keeps 16px inline padding. The rhythm is 8px, rows are 44px minimum, cards pad 24px and the interview card 32px. Body copy stops near 68ch.

Two breakpoints do the work: 760px turns the nav into a scrollable row under brand and language toggle; 620px turns the requirements table into stacked full-bordered rows with mono column labels.

### Named Rules
**The Flow Rule.** Home is a continuous numbered rail with a rule between steps; the first unfinished step gets a Marker wash and the primary action. Steps are numbered because the sequence is real information, not decoration.

**The No-Squeeze Rule.** Rows wrap or scroll; controls never shrink below 44px and text is never clipped.

## Elevation & Depth

One soft ambient shadow on cards: `0 2px 10px rgb(16 21 28 / 0.07)`. Rows are separated by hairlines, not elevation. Nothing floats; there are no modals or stacked elevation levels. Focus is a 2px outline in current colour at 3px offset, drawn inside controls at a tighter offset.

### Named Rules
**The Single Shadow Rule.** One shadow token exists. State is tint, border or a drawn mark, never a lift or a glow.

## Shapes

Corners are 2px for controls and stamps, 4px for containers. There are no pills. The disclosure caret and the completed check are drawn with CSS borders, never unicode glyphs. A dashed border is reserved for "unavailable" (disabled buttons) and "unproven or irreversible" (mapped-but-unconfirmed and the delete zone).

### Named Rules
**The Dashed Rule.** A dashed edge means unavailable, unproven or irreversible. It is never decoration.

**The Square Rule.** Stamps, buttons, cards and marks are square-cornered. Roundness is not a state language.

## Components

### Buttons
44px tall, 2px radius, 700 weight, 12px icon gap. Primary is Marker with ink text; secondary is Paper with a Rule border; ghost is underlined muted text; danger uses the gap pair. Disabled is Paper 2 with a dashed Pencil border.

### Stamps (chips)
Square mono labels, 3px / 8px padding, 0.6875rem at 700 weight with 0.06em tracking. Neutral stamps use Paper 2; state stamps use their pair and always carry the word.

### Cards / Containers
Paper surface, 1px Rule border, 4px radius, 24px padding, one soft shadow. The home flow deliberately uses hairline rows instead of cards.

### Inputs / Fields
44px minimum, Paper surface, 1px Rule border, 2px radius, mono caret. Focus shifts the border to Graphite and keeps the global outline. Busy buttons change their label; inputs stay readable.

### Score block (signature)
A mono score up to 5.5rem with an acid highlighter rule under it, the honest ceiling as a thin graphite marker on a square 14px bar, and a mono legend. The fill and the highlighter share one authored trace animation (700ms ease-out from a visible default), disabled under reduced motion.

### Route enter
Header navigation fades the incoming page in over 180ms with a 6px rise, driven by Motion in `src/app/template.tsx`. There is no exit animation. Reduced motion drops the rise; opacity may remain.

### Requirements table (signature)
Full hairline borders, mono uppercase header, hover tint, and one acid notch before each evidence row. Each evidence row prints the fact id in mono so a claim can be traced back to the vault. Below 620px each row becomes a bordered block with mono column labels.

### Fact list (signature)
One bordered list, hairline dividers, a square type stamp, wrapping text that cannot break the row, and actions that never shrink. Long groups collapse behind a CSS-drawn caret.

### Callouts
A full hairline border, a tinted surface and a small drawn square marker. Information uses Marker Wash; warn, bad and ok use their status pair for both border and text.

### Empty states
Centred inside a card with a headline, one muted sentence and at most one primary action. They are the only centred prose outside the interview card.

## Do's and Don'ts

### Do:
- Do keep every control at 44px minimum and pair every state colour with its word.
- Do use mono only for machine values and stamps, with tabular numerals in tables.
- Do design light and dark together and check contrast on both.
- Do use full borders, tint or a drawn mark to distinguish a surface.
- Do keep the two authored motion moments and respect reduced motion.

### Don't:
- Don't add pills, a second accent, a left accent bar on a rounded box, or hard offset shadows.
- Don't ship unicode glyphs as icons or section kickers above headings.
- Don't use the Marker for a status or a status colour for an action.
- Don't use dashed borders decoratively or centre body text outside empty states.
- Don't replace the flow rail with a grid of same-size cards.
