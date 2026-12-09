# Hyperframes Composition Brief: LearnHub

## Objective
Create a short launch-style brag video for LearnHub with voiceover and captions.

## Output
- Composition directory: `E:\FKodeLabs\Portfolio Projects\Learn-Hub\brag-output\composition\`
- Rendered video: `E:\FKodeLabs\Portfolio Projects\Learn-Hub\brag-output\brag.mp4`
- Format: landscape — 1920×1080
- Duration: ~19.8s (flex to VO; never past 25s)

## Source Material
- Project root: `E:\FKodeLabs\Portfolio Projects\Learn-Hub`
- Primary files read: `README.md`, `docs/case-study.md`, `apps/web/src/index.css`
- Product name: LearnHub
- Tagline / strongest claim: "A route, not a feed." — next open lesson derived; webhooks acknowledged once; outbox receipts never doubled
- Key UI or visual moment to recreate: the derived next-lesson highlight; the event-id ledger with acknowledge stamp
- Copy that must appear verbatim:
  - "NEXT — open"
  - "acknowledged"
  - "1 receipt · 0 duplicates"

## Creative Direction
- Tone preset: app-store
- Creative direction: chalkboard clarity over warm paper — cobalt structure, acid highlights
- Interpretation: tidy course UI, then a systems strip about the paid path
- Angle: a route, not a feed; the paid path is engineered for replays and crashes
- Hook: "A route, not a feed."
- Outro: "LearnHub. First lesson to shipped project."
- Avoid: gamified clichés, invented metrics

## Visual Identity
- Background: #f1efe8; card #faf9f4; clay #e7e0d2
- Text: #111318; muted rgba(17,19,24,0.62)
- Accent: #2743d6 (cobalt), #c6f24e (acid)
- Fonts: Inter (display + body), IBM Plex Mono (data)
- Visual references: course rail, kind tags, ledger rows, outbox card

## Storyboard
1. Hook — 3.4s — "A route, not a feed." + cobalt line draw
2. The route — 4.6s — lesson rows; done checks; NEXT highlight
3. The ledger — 4.4s — event-id rows; acknowledged stamp
4. The outbox — 4.6s — message card; crash; lease expiry; retry; metrics
5. Outro — 2.8s — "LearnHub." / "First lesson to shipped project."

## Audio
- Audio role: tidy app-store bed
- Audio arc: clean → progress → systems beat → resolution → fade
- Music: `assets/music/happy-beats-business-moves-vol-10-by-ende-dot-app.mp3`
- Music treatment: volume ~0.12, fade out last 1.5s
- Music cue guidance: detect via `npx hyperframes beats`; lock the NEXT highlight and the acknowledge stamp
- Audio-reactive treatment: none
- Audio-coupled moments:
  - Scene 1 — line draw tick
  - Scene 2 — tick per check
  - Scene 3 — stamp hit
  - Scene 4 — tick on retry
  - Scene 5 — low landing
- SFX selection guidance: soft ticks; one stamp
- SFX analysis guidance: brag skill `assets/sfx/sfx-analysis.md`
- Audio files: music → `composition/assets/music/`; VO → `composition/assets/voiceover.wav`

## Voiceover
- Enabled. `af_heart` via `npx hyperframes tts`; script in brag-plan.md

## Captions
- Five drops bottom-left synced to VO (text in brag-plan.md § Captions)

## Hyperframes Instructions
Load `hyperframes`, `hyperframes-registry`, `hyperframes-cli`, `media-use`.

Requirements:
- Real UI recreation: course rail + ledger rows + outbox card
- Text readable; floors honored
- 15–25s; flex to VO
- Music/SFX layer; music ducks
- Beat locks: NEXT highlight + acknowledge stamp (±0.15s)
- No audio-reactive
- Fonts: Inter / IBM Plex Mono (auto-resolved)
- `hyperframes check` before render — fix every error including contrast
- Local only
