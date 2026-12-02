# Set format prototype — approval evidence

Phone viewport: 390 × 844. These screenshots contain synthetic data only.

- [Logged timed set](01-timed-set.png): 30 seconds at 22.68 kg, with the next set ready.
- [Switching lb to kg](02-kg-switch.png): typed 50 lb becomes 22.68 kg; duration and RIR stay entered.
- [Legacy log](03-old-log.png): old records still show Reps, 40 lbs, and RIR exactly as before.

## Checks

- TypeScript check and both normal/prototype builds pass.
- Existing browser regression suite: 6/6 pass, using a throwaway local git store.
- Mobile acceptance: type/unit switches, draft preservation before and after a completed set, immutable logged values, mixed measures, reload, legacy display, and no horizontal overflow pass.
- Static prototype makes zero `/api/` requests, including on departure, keeps delivery `saved`, and does not create the normal app cache key.
- A prescribed timed set adds zero taps. Switching an untyped exercise to Seconds adds one tap: Seconds → number input → Finish Set, versus number input → Finish Set. Number-key taps are identical.
- Read-only compatibility replay against the actual program history: 15 sessions, 118 exercises, 195 sets; exact logged-set HTML matches main at `66390269f05c54cb67e34562f4104d89321d8986`, volume summaries match, and JSON round-trips without mutation. Historical source remains outside this public repo. Combined markup SHA-256: `99c083f88510a483e2c94a83b35e1190f9e28ed2355d235e95850f1adeb0cf2a`.
- Independent review found a cloned-array hydration bug that erased drafts on unit switches. Fixed and reproduced successfully in an independent mobile browser. No remaining blockers reported.

## Review choices

Unit switching converts the draft to two decimals; it does not merely relabel a number or convert stored history. Exercise defaults are session-local and each completed set records its own format. Duration uses whole seconds, and RIR remains optional in the same location. Future distance and load-kind extensions are documented but not exposed in the prototype. Repeated unit conversions can introduce small rounding differences in the draft; stored history never changes.

Prototype access uses the owner's BB Connect session and lasts while the local preview terminal is running. Production rollout and Point One brain changes remain unapproved.
