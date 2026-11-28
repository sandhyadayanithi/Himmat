---
name: "HERShield Design System"
description: "Clean, calm, and trustworthy light-mode design system for HERShield, an AI-powered women's safety Progressive Web Application."
---

## Overview

HERShield is an AI-powered women's safety Progressive Web Application designed to feel calm, reliable, and immediately actionable. Rather than dark, alarmist emergency interfaces, HERShield uses a bright white-based SaaS aesthetic with warm pineapple yellow (`#F4C542`) for primary safety actions and natural sage green (`#8BAF65`) for active protection states.

The interface prioritizes clarity under stress: generous whitespace, crisp `1px` borders (`#EEEEEE`), soft diffused shadows, and minimal Lucide iconography ensure every status indicator and action is scannable at a glance on mobile, tablet, and desktop.

- **Avoid:** Purple or violet shades, dark backgrounds, excessive gradients, unnecessary animations, and crowded dashboards.

## Colors

The palette is anchored on a pure white canvas (`#FFFFFF`) with high-contrast charcoal text (`#242424`) and subtle `#EEEEEE` borders. Pineapple yellow (`#F4C542`) is reserved for primary actions and key highlights, paired with dark charcoal text for high legibility. Natural green (`#8BAF65`) and success green (`#4F9B70`) communicate active safety monitoring and positive states, while soft warm cream (`#FFF9E8`) highlights key status cards without visual noise.

```yaml
colors:
  pineapple-yellow: "#F4C542"
  natural-green: "#8BAF65"
  light-accent-bg: "#FFF9E8"
  border-subtle: "#EEEEEE"
  text-secondary: "#777777"
  success: "#4F9B70"
  on-success: "#0E2000"
  success-tint: "#EEF7F1"
  on-success-tint: "#1D422C"
  danger: "#E46D6D"
  on-danger: "#2B0B0B"
  danger-tint: "#FDF0F0"
  light:
    primary: "#F4C542"
    on-primary: "#242424"
    primary-hover: "#E5B532"
    primary-container: "#FFF9E8"
    on-primary-container: "#3E2E00"
    secondary: "#8BAF65"
    on-secondary: "#0E2000"
    secondary-container: "#F2F7EC"
    on-secondary-container: "#1D3700"
    surface: "#FFFFFF"
    surface-container-low: "#FAFAFA"
    surface-container: "#F5F5F5"
    on-surface: "#242424"
    on-surface-variant: "#5F5E5E"
    outline: "#D4D4D4"
    outline-variant: "#EEEEEE"
```

## Typography

HERShield pairs **Wix Madefor Display** for crisp, approachable headings with **Instrument Sans** for highly legible UI labels and body copy, and **Red Hat Mono** for tabular session timers and timestamps.

Icons: Lucide

```yaml
typography:
  display-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Wix Madefor Display"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Wix Madefor Display"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Instrument Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-lg:
    fontFamily: "Red Hat Mono"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Red Hat Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

The layout uses a responsive **Fluid Grid** on mobile (`390px`) and tablet (`768px`) and a **Fixed-Max-Width Container** (`max-w-6xl`, centered) on desktop (`1280px`). An `8px` base spacing scale (with a `4px` micro-step) keeps cards, headers, and form controls aligned with generous breathing room.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy is established primarily through whitespace, subtle `1px` `#EEEEEE` borders, and very light ambient shadows (`0 1px 3px rgba(36, 36, 36, 0.04)`). Cards sit cleanly on the `#FFFFFF` canvas without heavy drop shadows or frosted-glass blurs.

## Shapes

Rounded corners create a friendly, approachable safety tool. Cards use `16px` (`rounded-lg`) or `12px` (`rounded-md`), buttons and inputs use `12px` (`rounded-md`), and status badges use full pill radii (`9999px`).

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Motion is minimal, calm, and purposeful. Button hovers and state transitions resolve in `150ms` using `ease-out` on color and opacity only. No decorative pulsing or looping animations are used.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Calm, reassuring, direct, and empowering. Avoid alarmist or overly technical phrasing.
- **Capitalisation:** Sentence case for body copy and descriptions; title case for brand and section titles where specified.
- **Button labels:** Clear action verbs ("Activate Safety Mode", "Stop Safety Mode", "Log In", "Create Account").
- **Timestamps & metrics:** Tabular numerals (`tabular-nums`) for session duration counters and safety check timestamps.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
