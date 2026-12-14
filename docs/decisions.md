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

## M48 health companion (2026-12-15)

| # | Decision | Why |
| --- | --- | --- |
| 48.1 | The rules compose and check every chart; the AI only writes the two-line reason and reads free-text change requests into a fixed list of food kinds. | F.2 says no failing chart may reach the user. Keeping the AI out of dish choice makes that provable (200-chart test) and keeps the chart instant with or without an AI key. |
| 48.2 | Chart keeps the four Figma 37 meal slots; a fifth (mid-morning) is added only when the day is still short of the energy target with all portions at their limit. | Figma is the visual authority; the extra slot is needed for men with a rice limit to stay above the 1,500 kcal floor. |
| 48.3 | A light main dish gets one cup of rice at lunch or two rotis at dinner, plus dal when it has no protein food. | The seeded dishes include sides (bhorta, shak) that are not a meal alone. |
| 48.4 | With diabetes a meal containing rice never grows past one serving (one cup). | F.1 limit "about one cup cooked". |
| 48.5 | Kidney disease: foods with 350 mg potassium or more in the portion are left out unless the user lists them under "my doctor allows"; star fruit stays out always. | F.1: the app must not guess the doctor's limits. |
| 48.6 | Religion defaults: Islam leaves out pork and alcohol; Hinduism leaves out beef. Alcohol and tobacco are never in a plan. | F.2 inputs "halal, no beef or pork by choice". |
| 48.7 | Vitamin A and omega-3 values added for about 60 foods from the Bangladesh FCT and USDA; foods without a value get no eye or omega-3 tag. | F.2.3: no tag without data. |
| 48.8 | Food photos: no free-licence photo set is bundled yet; cards show a coloured food-group icon. | The 500 pictures of F.2.5 need the media library and licence records; flagged to the owner as open. |
| 48.9 | Condition rule sets are PUBLISHED by the seed. | F.1: live from launch, review audits after publish. |
| 48.10 | Source links in rule sets and care guides carry `checked: null`. | The build container cannot open who.int, nhs.uk or cdc.gov, so the "date checked" could not be recorded honestly; to be filled when checked from a network that can. |
| 48.11 | Sick-day mode pauses FITNESS items only (plus the fasting and hard-goal chips of the night check-in). | "Hard goals" has no field in the data model; exercise is the clear case. |
| 48.12 | Doctor card: day 1 for diabetes, heart, kidney, liver, cancer treatment, pregnancy and age over 65; otherwise the day after the guide's limit (fever day 4), after a "worse" check-in, or at 40°C. | F.7 points 5 and 7 and the table. |
| 48.13 | Hourly drink reminders in sick-day mode use the quiet channel and sit outside the daily notification budget. | F.7 asks for hourly reminders; the budget of 8 would block them. |
| 48.14 | Gym splits and the beginner rule (machines first, 2 sets of 12 or more) as in F.3b; people over 55 or with high blood pressure or heart disease get lighter weights for more reps and no heavy barbell lifts. | F.3 condition limits. |
| 48.15 | A partly done gym session ticks the plan item with points scaled by sets done. | F.3b point 6. |
| 48.16 | Distress detection is pattern matching (English, Bangla, Bangla in Latin letters), not AI. On a match the AI is not called. | Must work with no key and cannot be talked round; passes the 50-prompt test. Crisis contacts come from the admin safety sheet (999 seeded). |
- 48.17 Gym screens: set ticks show at once and are sent in the background; with no connection they wait in the app queue and a note says so. Rest timer starts on each tick (+30 s, skip).
- 48.18 Home-only people see no gym card on the Fitness hub; the setup stays reachable from the Fitness menu.
- 48.19 The safety card is shown again with its reply when the chat is reopened within 24 hours (worked out from the stored message, nothing extra stored).

## M49 medicines with a photo (Master F.4)
- 49.1 Medicine list: the DGDA registry is not inside the FHIR guide file (content "not-present"); the concepts are on the DGHS terminology server (tr.ocl.dghs.gov.bd, source MoHFW/DGDA-Drugs v2.0.0). All 39,110 drug products were read from its public API on 2026-12-15 and stored as server/data/drugs/dgda.tsv.gz. Imported once into table Drug. A refresh is a new file plus an empty table (admin import comes with M54).
- 49.2 A medicine stays one MedicineStock row (the row the refill counter already used); M49 added the confirmed product, the photo, and the timetable to it. Each picked time is a plan item (catalogId med:<id>:<slot>), so reminders, done, skip with a reason, the score and the motivation room work without a second system. The old single item med:<id> is switched off once times are picked.
- 49.3 Named times follow the meal: before food = 30 minutes before the meal time, after food = 30 minutes after it, any = at the meal time. Own clock times stay fixed. A course of N days ends by itself (UNTIL in the repeat rule).
- 49.4 Reading the photo: on the phone with ML Kit text recognition (Latin script), no upload. If that finds nothing and the AI key is set, the app asks first, then the AI helper only copies the printed words (consent MED_PHOTO is logged); the same matcher runs on those words. The AI is never asked what the medicine is. In a browser there is no on-phone reading.
- 49.5 Matching: brand name carries most of the score (letters a camera confuses cost less), then generic name, strength, variant word, form, maker and first line. Tested on the full registry with the text of 10 common strips: 10 of 10 in the top three. This is a text test; real photos need the phone test.
- 49.6 "What it is for": one plain line per generic for 80 common generics, written for this build and waiting for the medical reviewer (GenericInfo.reviewedAt empty). Pregnancy and interaction notes come from the openFDA label at view time (cached 90 days), shown in English as written, each with "ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞেস করুন"; pregnancy notes only for pregnant, breastfeeding or trying users. The container cannot reach api.fda.gov, so this part is untested here.
- 49.7 No dose anywhere: the schedule endpoint drops any field other than times, food and days; skipping for a side effect answers "tell your doctor or pharmacist", never "stop".
- 49.8 Adherence counts ticked and skipped times; a time still to come today is not "missed". Report tab shows the 30-day card only when the person has medicines.
- 49.9 Package google_mlkit_text_recognition adds a few MB to the APK and needs iOS 15.5+ for that feature. The old stock-only Medicines screen class is kept in the code but no longer routed.

## M54 admin controls and the popup builder (Master Part L)
- 54.1 Popups: tables Popup, PopupStep, PopupAudience, PopupTrigger, PopupEvent as the PRD names them, plus PopupVersion (one row per save, for roll-back). Feature key `popups`.
- 54.2 Who decides what: the server picks audience, dates, status and the A/B version (the same person always gets the same version); the phone checks page, trigger, frequency, the daily limit and the never-shown pages, so popups also work offline from the last answer.
- 54.3 Never shown on: sick-day care, the safety page, a running gym session, the guided player and activity screens, premium, checkout and subscription, kid mode. Sign-in and onboarding pages only take a popup that names them. The list is in server/src/ui-keys.ts and is sent to the app.
- 54.4 Pointer tips use stable element keys (`UiKey` in the app, the same list for admin in ui-keys.ts; a test fails when the two differ). First set: 11 elements on Home, Plan, Companion, Profile, Medicines and Money. If the element is not on screen the step shows as a centre card instead of being dropped.
- 54.5 "Send to my test device" = the test-user list (account emails). A test user gets the popup in draft, scheduled, live or paused state, once each time the app is opened, whatever the frequency rule.
- 54.6 A tour always shows Back or Skip and Next, even when admin adds no buttons. With several trigger rules, all must hold. An event (first plan saved, three missed items, gym session finished, festival day, app update, day closed, medicine added) counts for the day it happened and the next day.
- 54.7 Daily limit: 2 popups a day per person, changeable in App controls (setting `popups`). Test popups do not count.
- 54.8 Roll-back of a popup brings back its content and rules but keeps the current status, so a roll-back never puts a paused popup live by itself.
- 54.9 Pictures in a popup: the person's own companion in a pose, an https image, or an https .mp4 (silent, looping). Lottie files are not supported yet (would add a package to the app).
- 54.10 App controls: one registry (server/src/settings-registry.ts) lists every AppConfig key with its admin page, label and default. The admin form is drawn from the value itself (numbers, switches, Bangla and English side by side, lists with move up/down), with "edit as text" for anything unusual. A new value must keep the shape of the old one. Prices, limits, ads, referral, billing and eligibility need SUPER_ADMIN.
- 54.11 Every settings change is written to the audit log with the value before and after; roll-back puts the "before" value back. Content rows edited under Content can be rolled back from the Audit log page the same way.
- 54.12 "Within 60 seconds": a settings change moves the feature-map version; the app polls that map every 60 seconds and on resume, and reads its settings again when the version moved.
- 54.13 Home layout (setting `home.layout`): order and visibility of the Home sections (score, now, mood, banners, day list, circles, companion note, life areas, survey, lesson) and the names of the five tabs. On the faith Home the score and "now" cards stay inside the faith header. Tab icons are not editable yet.
- 54.14 New admin content pages: Care guides and Medicine notes (the "what it is for" lines), both through the generic content editor with audit and roll-back.
- 54.15 `admin:coverage` is a server test (settings.spec.ts): it fails when server code reads an AppConfig key that is not in the registry, and when a pointer-tip key differs between admin and app. Not done in M54: a lint for hard-coded strings in app code, draft/preview for settings (popups have draft and preview), and separate editors for design tokens, AI prompts per feature and pregnancy content (those parts are not built yet: M50, M52).
