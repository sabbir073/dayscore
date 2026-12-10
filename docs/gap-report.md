# DayScore gap report (Phase 4)

Generated 2026-12-10T14:46 UTC. Source of truth: `docs/gap.json` (also loaded into Admin → QA and verify).

## Stack check

The code is on the Master PRD stack: Flutter app (`app/`), NestJS + Prisma + Postgres API (`server/`). The admin is a Next.js static site served by the API (`admin/`), not Flutter web; that was an earlier owner-approved choice and is kept. Nothing needs to move.

## Scope of this pass

Phase 4 Part 2.1 (48 owner-failed items), Part 3 P0 fixes and Part 5 QA center. Phase 1/2/3 full checklist rows are imported in the next audit pass (M42/M43).

Status rules (PRD 4.2): DONE needs a passing tagged test or a recorded QA run. Items that are built but not yet seen working on the owner's phone stay PARTIAL until the owner marks them OK in the QA center.

## Totals

| Status | Count |
| --- | --- |
| DONE | 16 |
| PARTIAL | 41 |
| MISSING | 0 |
| BROKEN | 0 |
| NOT_APPLICABLE | 0 |

Before this pass the same 48 owner items were 44 MISSING + 4 BROKEN. Now 0 MISSING, 0 BROKEN.

## Owner-failed items (Part 2.1) and P0 fixes

| ID | Requirement | Owner mark | Status | Evidence | How verified | Milestone |
| --- | --- | --- | --- | --- | --- | --- |
| P0.3.1 | Every exercise/prayer/breathing/face/recovery/kids step shows how-to media (animation, uploaded video or video link) | P0 | DONE | server/src/seed/p3/poses.ts (archetypes for all kinds); admin.ts missingMedia() publish guard; GET /admin/activities/coverage; admin How-to media page | TEST | M40 |
| P0.3.2 | Steps count by themselves (sensor + Health Connect/Apple Health, sync at open and every 30 min); run tracker with foreground GPS, filters, splits, voice, indoor mode, auto-complete | P0 | PARTIAL | app/lib/core/steps.dart, app/lib/core/p4.dart Boot, app/lib/screens/player.dart StepsScreen/RunScreen, POST /runs (mode, steps, auto-tick) | OWNER | M40 |
| P0.3.3 | Every guided routine shows demo, reps/timer, sets, rest, next preview, auto-next | P0 | PARTIAL | app/lib/screens/player3.dart (all routine types), /fitness/session -> TodaySessionScreen (timer-only screen removed) | OWNER | M40 |
| 2.4 | QR code on /me | no | PARTIAL | app/lib/screens/p4.dart showMyQr; QR button on Me header | OWNER | M41 |
| 2.7 | Circle wizard with emoji picker (name + emoji + purpose) | Missing Emoji | PARTIAL | app/lib/screens/social.dart CircleNewScreen (4 steps: name+emoji, plan, goal, review) | OWNER | M41 |
| 2.13 | Health-profile substitution in circle plans ("adjusted for you") | Not Found | PARTIAL | server/src/api-social.ts plan publish (adjusted); social.dart "Adjusted for you" card | OWNER | M41 |
| 2.18 | Nudges max 3 a day per member, never negative | Not Found | DONE | POST /circles/:id/nudge; member sheet + who-needs-help list | TEST | M41 |
| 2.23 | Buddy pairing, who needs help, reschedule one member block, festival light plan | Missing Block | PARTIAL | api-p4.ts circles/:id/help/reschedule/light; social.dart _member sheet, _NeedsHelp, menu light plan | OWNER | M41 |
| 2.29 | Accountability buddy (mutual, one per circle, change once in 7 days) | Not Found | PARTIAL | api-social.ts buddy (request/accept, buddyChangedAt); board askedMe/asked; accept button | OWNER | M41 |
| 2.31 | Friend-example nudges with consent and caps | Not Found | DONE | api-p4.ts P4Jobs.friendExamples (1/day, 18:00 local, anonymous without consent); POST me/examples/dismiss | TEST | M41 |
| 2.33 | Coaching style rules for comparisons (soft/direct/firm) | Not Found | DONE | api-p4.ts exampleCopy() | TEST | M41 |
| 3.9 | Child profiles kept off every board | Not Found | DONE | api-social.ts leaderboard excludes UNDER_18 and family TEEN/CHILD | TEST | M41 |
| 4.5 | Benefit card (2-4 lines, reference, no promises) | Not Found | PARTIAL | player3.dart benefit card | OWNER | M41 |
| 4.6 | Skip with reason; pain stops the session and opens the safety sheet | Not Found | PARTIAL | player3.dart _painStop | OWNER | M41 |
| 4.7 | Progress n/N, time left, pause, resume after exit | Not Working | PARTIAL | player3.dart (time left, pause on background, resume card, 12 h) | OWNER | M40 |
| 4.14 | Prayer learn / practice modes | Not Working | PARTIAL | player3.dart learn/practice for PRAYER | OWNER | M40 |
| 4.15 | Sick check before recovery/exercise routines | Not Working | PARTIAL | POST /health/sick-check; player3.dart sick sheet; days.ts freezes FITNESS tasks when sick | TEST | M40 |
| 4.16 | Media rules and text + TTS fallback | Missing | PARTIAL | player3.dart full instruction TTS when no demo or in learn mode | OWNER | M41 |
| 5.4 | Body milestones hidden for under-18 and ED; 0.5 kg/week cap | Not Found | PARTIAL | api-guided.ts WEIGHT_STEP (maxPerWeek 0.5, hidden for edFlag/UNDER_18) | OWNER | M41 |
| 5.5 | /milestones path screen with a why line per node | Not Found | PARTIAL | app/lib/screens/p4.dart MilestonePathScreen; GET /milestones returns reached | OWNER | M41 |
| 6.4 | Face yoga and skincare checklist | Not checked | PARTIAL | p4.dart SkincareScreen (/skincare), link from Face routines | OWNER | M41 |
| 6.6 | /fitness/steps with sensor + Health Connect, manual entry, steps task | Not checked | PARTIAL | player.dart StepsScreen; steps.dart connectHealth/syncHealth | OWNER | M40 |
| 6.9 | Women low-impact and kids routines | Not Found | PARTIAL | player.dart RoutinesScreen audience filter (Women, Gentle, Kids) | OWNER | M41 |
| 6.10 | Home-screen shortcuts and Android widgets | Not Found | PARTIAL | Widgets.kt ScoreWidget/StepsWidget; quick_actions in core/p4.dart | OWNER | M41 |
| 6.12 | Ramadan variant of every program | Not Found | PARTIAL | seed-p4.ts (19 variants); api-guided.ts swaps to variant in Ramadan; list hides variants | QA_RUN | M41 |
| 7.1 | Tahajjud/Duha/Ishraq tasks; per-prayer reminder offsets | Not Found | PARTIAL | GET/PUT /me/prayer-alerts; faith.dart PrayerSettingsScreen | OWNER | M41 |
| 7.2 | Adhan library, per-prayer sound/vibrate/silent, adhan-answer | Not Found | PARTIAL | core/p4.dart PrayerAlerts (local notifications, channels), res/raw adhan files | OWNER | M41 |
| 7.3 | Quran reader with translation, audio, bookmarks, resume | Not Working | PARTIAL | Rebuilt in Phase 3 M29 (app/lib/screens/quran.dart, /quran/*); tested locally | OWNER | M40 |
| 7.5 | Daily hadith with reference + searchable collection | Not Found | PARTIAL | GET /hadith/today, /hadith; p4.dart HadithScreen; 40 hadith (pending faith review) | OWNER | M41 |
| 7.18 | Curated Islamic articles; check question in learn routines | Not Found | PARTIAL | GET /faith/articles; p4.dart FaithArticlesScreen + learnCheck; 8 articles | OWNER | M41 |
| 8.6 | 10-question routine-style quiz | Not Found | PARTIAL | lifeos.dart RoutineTemplatesScreen._quiz (10 questions from config) | OWNER | M41 |
| 9.8 | Energy floors 1200/1500 and hidden numbers for under-18/ED | Not Found | DONE | api-health.ts nutrition/target; health.dart FoodLog hidden-number notes + user toggle | TEST | M41 |
| 11.3 | One-tap why card on every task | Not Found | PARTIAL | GET /tasks/:id/why; tasks.dart showWhy; TaskCard info button | OWNER | M41 |
| 13.1 | Circles tab in the tab bar | Not checked | PARTIAL | shell.dart (Circles is tab 3; Companion moves to Home and Me) | OWNER | M41 |
| 13.2 | Circle groups, why, identity line, safety badge, Ramadan banner | Not Found | PARTIAL | home.dart | OWNER | M41 |
| 17.12 | 1,000+ foods, 60 dishes, portion words | Not checked | DONE | GET /admin/qa/content (1028 foods, 60 dishes) | TEST | M41 |
| 21.1 | Six share-card types | Not Found | PARTIAL | server/src/share.ts TYPES (8); p4.dart share studio | OWNER | M41 |
| 21.2 | Brand footer on every card | Not Found | PARTIAL | share.ts cardSvg footer | OWNER | M41 |
| 21.5 | Six free themes + premium themes | Not Found | PARTIAL | share.ts THEMES (6 free, 3 premium); studio locks premium on Free | OWNER | M41 |
| 21.6 | Three headline variants per type | Not Found | PARTIAL | ShareCardTemplate headlines x3; studio picker; funnel per variant | OWNER | M41 |
| 21.7 | Scannable QR, readable text on cards | Not Found | PARTIAL | share.ts og.png 1200x630 via sharp + Noto Sans Bengali | OWNER | M41 |
| 21.10 | Pre-filled editable caption with link | Not Found | PARTIAL | POST /share/cards caption; studio caption field | OWNER | M41 |
| 21.11 | No reward for sharing itself | Not Found | DONE | share.ts creates no points; studio says so | TEST | M41 |
| 21.12 | Rich link preview on Facebook and WhatsApp | Not Found | PARTIAL | GET /c/:id with og:image | OWNER | M41 |
| 21.13 | Link opens Play Store on Android | not added | PARTIAL | share.ts toStore() 302 with referrer | OWNER | M41 |
| 21.16 | Install referrer applies the invite after install | not added | PARTIAL | MainActivity.kt referrer channel; core/p4.dart applyReferrer | OWNER | M41 |
| 21.18 | Sensitive data never on cards | Not Found | DONE | share.ts safePayload | TEST | M41 |
| 21.19 | Faith items only when turned on | Not Found | DONE | share.ts + PUT /me/share-faith | TEST | M41 |
| 21.21 | Delete a card; link falls back to app page | Not Found | PARTIAL | DELETE /share/cards/:id; MyCardsScreen | OWNER | M41 |
| 21.23 | Share funnel and A/B in admin | not added | PARTIAL | GET /admin/share/funnel; admin Share funnel page | OWNER | M41 |
| End.1 | Full path: invite -> circle -> guided session -> milestone -> board | Not Found | PARTIAL | QA test world (seed-world) gives the accounts | QA_RUN | M41 |
| P4.5.1 | Requirements board with owner marks and CSV export | - | DONE | admin QA and verify page; /admin/qa/requirements | TEST | M39 |
| P4.5.2 | Time travel and simulate N days for test accounts | - | DONE | /admin/qa/time-travel, /simulate (test accounts only) | QA_RUN | M39 |
| P4.5.3 | Run jobs now | - | DONE | /admin/qa/jobs/:name | QA_RUN | M39 |
| P4.5.4 | Test premium for N days | - | DONE | /admin/qa/premium | QA_RUN | M39 |
| P4.5.5 | Build info, content packs, schema, rule tests | - | DONE | /admin/qa/build, /content, /tests | TEST | M39 |
| P4.5.6 | Test world: 8 users, 2 circles, buddy pair, family, 30 days | - | DONE | /admin/qa/seed-world | QA_RUN | M39 |

## Guided routines × steps media (P0 3.3)

Every step of every published routine resolves to how-to media (pose animation at minimum). Live check: Admin → How-to media, or `GET /admin/activities/coverage` (`bareSteps` must be empty). At this audit: 595 of 595 steps covered, 334 activity items with animations. Publishing a routine or program with a bare step is refused by the API.

## Not done yet (honest list)

- Phase 1 and Phase 3 checklists are not yet imported row by row into `gap.json` (M43).
- Phase 2 developer/long-test/pay items (160) still need their evidence runs in the QA center (M42).
- Golden screenshots at 3 sizes, xlsx export (CSV is there), privacy probes and a Flutter `integration_test` that opens every routine are not built yet.
- Background step sync every 2-3 hours with WorkManager is replaced by Health Connect reads on open and every 30 minutes (see decisions).
