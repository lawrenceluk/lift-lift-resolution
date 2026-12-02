# Set formats — revised approval prototype

The plan sets the format. The default set card has no format switches and keeps the original three-input layout. The demo hold has `measure: "seconds"` and inherits program `defaults.unit: "kg"`; the squat explicitly overrides to lb. With neither default present, lb applies. Normal logging adds zero taps.

The rare escape hatch is two taps: exercise ⋮ → **Use reps/seconds** or **Use lb/kg**. It reuses the existing menu, opens no screen, and affects only the session’s next-set default. Unit overrides convert the draft; type overrides clear the draft quantity. Completed sets retain their own type, unit, and values.

Phone viewport: 390 × 844; screenshots contain synthetic data only:

- [Plan-authored timed set](01-plan-timed.png)
- [Rare unit override](02-unit-override.png)
- [Unchanged legacy log](03-old-log.png)
- [Escape hatch in the existing menu](04-escape-hatch.png)

## Contract and validation

`POINT-ONE.md` defines exercise measure, program/user unit defaults, exercise overrides, and explicit set actuals. [Proposed brain patch](workout-plan.patch) updates `skills/workout-plan.md` to emit the fields and ingest timed sets separately from rep-volume/progression. It applies cleanly against source blob `cc613eb924b511144fd459376a4a005e6b52cd9f` in a temporary copy. The Point One repository was not edited.

TypeScript and normal/static builds pass. Existing browser sync suite: 6/6 pass with a throwaway git store. Mobile acceptance covers inherited/default/overridden units, rare menu changes, draft preservation, mixed formats, reload, legacy rendering, no horizontal overflow, and zero API requests even on departure. The prototype keeps delivery saved/device-only and uses a separate cache.

Read-only compatibility replay: 15 real historical sessions, 118 exercises, 195 sets render exact logged-set HTML matching main at `66390269f05c54cb67e34562f4104d89321d8986`; volume summaries match and JSON round-trips without mutation. Source JSON stays outside this public repository. Combined markup SHA-256: `99c083f88510a483e2c94a83b35e1190f9e28ed2355d235e95850f1adeb0cf2a`.

Independent review of this revision reproduced plan-default and per-exercise override behavior, two-tap menu changes, draft preservation, unchanged logged values and reload, and zero API requests. No blockers reported.

Draft conversion rounds to two decimals. No new dependencies, tables, jobs, screens, or production effects. The phone preview requires the owner's BB Connect session and the persistent local preview terminal. Approval is still required before merge/deployment or applying the brain patch.
