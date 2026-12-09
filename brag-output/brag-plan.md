# Brag Plan: LearnHub

## What is this app?
A three-app learning monorepo: a learner site with a real course route (modules → lessons with kinds and objectives), an admin ledger reading real enrollment/order records, and one Express API. Stripe checkout is retry-safe and webhook-safe; receipts go through a Mongo-leased outbox so a crashed worker retries, never doubles.

## The angle
A route, not a feed. The next open lesson is derived from what you finished — and the paid path is engineered for replays, crashes, and refunds.

## Hook (first 2-3 seconds)
"A route, not a feed." on chalk with a cobalt route line.

## Key moments (the middle)
- The course rail: lesson rows with kind tags (LESSON / LAB / CRITIQUE / PROJECT); finished rows get acid checks; the next open lesson highlights in cobalt.
- The webhook ledger: a replayed `evt_` id is already claimed — acknowledged, not re-fulfilled.
- The outbox: a message with a dedupe key under a lease; a crashed worker's lease expires and the send retries — "1 receipt · 0 duplicates".

## Outro / punchline
"LearnHub." then "First lesson to shipped project."

## User flow worth showing
Route: complete lesson → next open lesson derived. Paid path: checkout → webhook verified → event claimed once → receipt outbox.

## Voiceover script
1. "A feed says what's new. A route says what's next." (~3s)
2. "Every lesson names the work it enables. The next open lesson is derived." (~4.5s)
3. "Checkout retries safely. Replayed webhooks are acknowledged once, by event id." (~4.3s)
4. "Receipts go through an outbox — a crash retries the send, never doubles it." (~4.5s)
5. "LearnHub. First lesson to shipped project." (~2.8s)

## Tone
- Preset: app-store
- Creative direction: chalkboard clarity over warm paper — cobalt structure, acid highlights
- Interpretation: tidy course UI, then a systems strip about the paid path

## Format: landscape — 1920×1080
## Duration: ~19.8s (flex to VO)

## Visual identity (from the project)
- Background: #f1efe8 (chalk); card #faf9f4; clay #e7e0d2
- Text: #111318 (ink); muted rgba(17,19,24,0.62)
- Accent: #2743d6 (cobalt), #c6f24e (acid)
- Display font: Inter (Space Grotesk stand-in if auto-resolve fails); Mono: IBM Plex Mono
- Strongest visual element: the derived next-lesson highlight; the event-id ledger

## Share copy (draft)
LearnHub: a course is a route, not a feed. Lessons name the work they enable, the next open lesson is derived from what you finished, and the paid path survives retried checkouts, replayed webhooks, and crashed workers — one receipt, zero duplicates.

## Audio direction
- Role: tidy app-store bed
- Music: happy-beats-business-moves-vol-10
- Music treatment: volume ~0.12, fade out last 1.5s
- Music cue guidance: detect via `npx hyperframes beats`; lock the next-lesson highlight and the acknowledged stamp
- Audio-reactive treatment: none
- SFX posture: soft ticks; one acknowledge hit
- Audio-coupled moments: lesson checks, highlight, ledger row, outbox retry
- Restraint rule: app-store restraint

## Captions (drops, bottom-left)
1. "A route, not a feed."
2. "Next lesson: derived."
3. "Replayed? Acknowledged once."
4. "Crash-safe receipts."
5. "First lesson to shipped project."

## Storyboard

### Scene 1 — Hook — 3.4s
Chalk. "A route," ink — "not a feed." cobalt. A cobalt route line draws across. VO 1. Caption 1.
Sequential/interaction: none
Audio intent: clean open
Audio-coupled idea: line draw tick
Music: low
Transition mood: clean → Scene 2

### Scene 2 — The route — 4.6s
Course rail: kicker "MODULE 2 · LAYOUT"; four lesson rows with kind tags; rows 1–2 get acid "done" checks; row 3 highlights cobalt "NEXT — open"; row 4 locks. VO 2. Caption 2.
Sequential/interaction: yes — checks land, highlight flips
Audio intent: progress energy
Audio-coupled idea: tick per check
Music: continues
Transition mood: clean → Scene 3

### Scene 3 — The ledger — 4.4s
Kicker "WEBHOOK LEDGER". Mono rows: "evt_2 · claimed · fulfilled" and "evt_3 (replayed) · already claimed · acknowledged". An "ACKNOWLEDGED ONCE" stamp lands. VO 3. Caption 3.
Sequential/interaction: yes — rows, stamp
Audio intent: the systems beat
Audio-coupled idea: stamp hit
Music: continues
Transition mood: clean → Scene 4

### Scene 4 — The outbox — 4.6s
Kicker "RECEIPT OUTBOX". A message card: "mail #17 · dedupe key r-9f2a · lease 45s". A "worker crashed" chip appears; the lease bar runs out; "lease expired → retried". Metric line: "1 receipt · 0 duplicates". VO 4. Caption 4.
Sequential/interaction: yes — crash chip, lease bar, retry
Audio intent: resolution of doubt
Audio-coupled idea: tick on retry
Music: low
Transition mood: soft → Scene 5

### Scene 5 — Outro — 2.8s
"LearnHub." + "First lesson to shipped project." VO 5. Caption 5. Music fades.
Sequential/interaction: none
Audio intent: resolution
Audio-coupled idea: low landing
Music: fades

**Music mood for this video:** tidy, app-store
**Audio summary:** quiet bed; the acknowledge stamp and the retry are the accents.
