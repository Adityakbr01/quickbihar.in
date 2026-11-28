# Discover Dining Out Restaurants In Patna And Book A Table

## Mission

Create implementation-ready, token-driven UI guidance for Discover Dining Out Restaurants In Patna And Book A Table that is optimized for consistency, accessibility, and fast delivery across web app.

## Brand

- Product/brand: Discover Dining Out Restaurants In Patna And Book A Table
- URL: https://www.swiggy.com/dineout
- Audience: readers and knowledge seekers
- Product surface: web app

## Style Foundations

- Visual style: clean, functional, implementation-oriented
- Main font style: `font.family.primary=Gilroy`, `font.family.stack=Gilroy`, `font.size.base=13px`, `font.weight.base=200`, `font.lineHeight.base=17px`
- Typography scale: `font.size.xs=10px`, `font.size.sm=13px`, `font.size.md=13.28px`, `font.size.lg=14px`, `font.size.xl=16px`, `font.size.2xl=18px`, `font.size.3xl=18.72px`, `font.size.4xl=20px`
- Color palette: `color.border.default=#02060c`, `color.surface.base=#000000`, `color.text.tertiary=#0000ee`, `color.text.inverse=#ffffff`, `color.surface.raised=#ff5200`
- Spacing scale: `space.1=8px`, `space.2=16px`
- Radius/shadow/motion tokens: `radius.xs=16px`, `radius.sm=20px` | `motion.duration.instant=100ms`

## Accessibility

- Target: WCAG 2.2 AA
- Keyboard-first interactions required.
- Focus-visible rules required.
- Contrast constraints required.

## Writing Tone

Concise, confident, implementation-focused.

## Rules: Do

- Use semantic tokens, not raw hex values, in component guidance.
- Every component must define states for default, hover, focus-visible, active, disabled, loading, and error.
- Component behavior should specify responsive and edge-case handling.
- Interactive components must document keyboard, pointer, and touch behavior.
- Accessibility acceptance criteria must be testable in implementation.

## Rules: Don't

- Do not allow low-contrast text or hidden focus indicators.
- Do not introduce one-off spacing or typography exceptions.
- Do not use ambiguous labels or non-descriptive actions.
- Do not ship component guidance without explicit state rules.

## Guideline Authoring Workflow

1. Restate design intent in one sentence.
2. Define foundations and semantic tokens.
3. Define component anatomy, variants, interactions, and state behavior.
4. Add accessibility acceptance criteria with pass/fail checks.
5. Add anti-patterns, migration notes, and edge-case handling.
6. End with a QA checklist.

## Required Output Structure

- Context and goals.
- Design tokens and foundations.
- Component-level rules (anatomy, variants, states, responsive behavior).
- Accessibility requirements and testable acceptance criteria.
- Content and tone standards with examples.
- Anti-patterns and prohibited implementations.
- QA checklist.

## Component Rule Expectations

- Include keyboard, pointer, and touch behavior.
- Include spacing and typography token requirements.
- Include long-content, overflow, and empty-state handling.
- Include known page component density: links (770), cards (38), buttons (37), lists (8).

- Extraction diagnostics: Audience and product surface inference confidence is low; verify generated brand context.

## Quality Gates

- Every non-negotiable rule must use "must".
- Every recommendation should use "should".
- Every accessibility rule must be testable in implementation.
- Teams should prefer system consistency over local visual exceptions.
