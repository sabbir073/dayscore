# Decisions log (Phase 4)

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-10 | Bangla font is AbuJMAkkas (owner's choice), replacing Hind Siliguri. | Owner request. Its licence (Lipighor EULA) does not clearly allow embedding in an app; ask admin@lipighor.com for written permission before the store release. |
| 2026-12-10 | Android minSdk raised from 24 to 26 (Android 8.0). | The Health Connect plugin needs it. Android 7 phones (about 1% in Bangladesh) can no longer install updates. |
| 2026-12-10 | Steps: phone sensor while the app runs, plus a Health Connect / Apple Health read of the whole day at app open, on resume and every 30 minutes. No WorkManager background network sync. | Health Connect already keeps the whole day, so reading it on open gives full-day steps; a background isolate refreshing tokens risks logging the user out. |
| 2026-12-10 | Circles replaces Companion as the third tab; Companion opens from Home and Me. | PRD 13.1 needs a Circles tab and the bar holds five items. Owner was asked; this was the recommended option. |
| 2026-12-10 | Adhan alerts are local notifications scheduled 7 days ahead, re-planned at every open. | Works offline and without a push server; exact alarms used where Android allows. |
| 2026-12-10 | Share card picture is drawn on the server (SVG → PNG with sharp, Noto Sans Bengali for Bangla). | Same picture for link previews (og:image) and the share sheet; resvg broke Bangla shaping. |
| 2026-12-10 | Run distance never typed by hand; indoor mode uses steps × stride (from height, editable). | PRD 3.2: no field asks the user to type distance. |
| 2026-12-10 | GPS filters: drop fixes worse than 20 m and jumps faster than 8.5 m/s; ignore moves under 2 m. | PRD 3.2 accuracy rule; 8.5 m/s is above a fast sprint. |
| 2026-12-10 | Ramadan program variants are separate programs (`variantOf`), hidden from the list and swapped in during Ramadan. | Keeps progress per variant; admin can edit each. |
| 2026-12-10 | Built-but-unseen items are PARTIAL in the gap report, not DONE. | PRD rule: DONE only with a test or the owner's check. |
| 2026-12-15 | M46: intro screens (language, name, gender, faith, work, goals, wake/sleep) stay in the app; the life questions after them come from `OnboardingQuestion` rows (admin-editable, `showIf` checked by a small safe parser, no eval). | PRD B.1 asks every question in admin; the intro screens set the theme and companion instantly, so they stay native. |
| 2026-12-15 | Health questions open only after a consent screen; "Skip health questions" hides body, eyes, conditions, pregnancy and medicines. | PRD B.1 sensitive chapters. |
| 2026-12-15 | Life analysis = pure rules (`lifeplan.ts`, WHO Asian BMI cut-offs, admin override `lifeplan.bmi`) + AI wording; any AI line whose `rule` id is not in the rule list is dropped, and without an AI key the rule texts are shown. | PRD B.3/B.5: no claim without a rule behind it. |
| 2026-12-15 | The proposed routine is built from the plan catalog (same items as "Build my own plan"), placed on the person's anchors; medicines use the person's own times; school children get a school-time block. Approving adds the items; anything tapped off is skipped. | One plan engine (Part C/K.3). |
| 2026-12-15 | Existing users see a Home card "Let me know you better" until they approve a life-analysis routine (`/life`). | Old accounts and people who stopped mid-way can finish later (B.1 resume). |
| 2026-12-15 | M47: the existing `UserTask` + `TaskLog` day engine stays (no new `DayPlanItem` table); windows, deadlines, tiers and states are computed per item (`loop.ts`). `TaskLog` gains status `DONE_LATE` and `reason`. | PRD: change tables in place; the plan engine already builds each day from UserTask. |
| 2026-12-15 | A tick counts as late only from the "আজ সময়মতো হয়নি" section or the motivation room; a tick in the plain day list stays full credit. | People often log at night what they did on time; the honest-logging rule wins. |
| 2026-12-15 | Default care repeats: 3 times, every 10 minutes (PRD allows up to 5); admin changes it in `loop.defaults`. | Five alarms for one prayer reads as nagging (no-shame rule). |
| 2026-12-15 | Travel day rests work, study, exercise and money items; prayers, medicines, health checks and meals always stay. | Safety items are never auto-removed. |
