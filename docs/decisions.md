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

## M50 pregnancy, birth and the first year (Master Part G)
- 50.1 Tables: PregnancyProfile, PregnancyLog, AntenatalVisit, PregnancyMember, BabyLog, PregnancyWeek, PregnancyContent (migration 20261215190000_pregnancy). Every personal value (weight, BP, sugar, symptoms, mood, movement counts, contraction times, visit results, the delivery plan) is sealed with AES-256-GCM before it is stored.
- 50.2 Who sees it: feature keys `pregnancy` and its parts are ON only for a woman whose health profile says pregnant or postpartum (the eligibility rule from M53). Starting needs a female account aged 15 to 50. Starting, the "born" step and ending switch the life stage, so every other feature that reads it (diet chart, gym plan, fasting) follows at once.
- 50.3 Dates: week = days since the first day of the last period / 7; due date = that day + 280. A due date from the doctor wins and moves the week. Check-up dates follow the WHO 2016 schedule of 8 contacts (weeks 12, 20, 26, 30, 34, 36, 38, 40) and move with the due date unless she typed her own date or the visit is done. Td doses follow the DGHS 5-dose schedule and count doses she already had.
- 50.4 Numbers the rules use (setting `pregnancy.rules`, editable in App controls): movements counted from week 28, 10 movements in 2 hours is reassuring, a count under half her usual raises the red card; contractions every 5 minutes lasting 60 seconds for 60 minutes = go; BP 140/90 = see a doctor today, 160/110 = go now; sugar 5.3 fasting, 7.8 one hour, 6.7 two hours after food (mmol/L); weight-gain ranges by starting BMI from the IOM 2009 table. These need a doctor's check before release.
- 50.5 Red card: any danger sign (8 pregnancy signs, plus mother and newborn signs after birth), a severe BP or sugar value, fewer movements, or regular close contractions opens one card with "Call 999", her facility's number and the map link. The app never tells her to wait.
- 50.6 Day list: rest on the left side, a gentle walk, the movement count (from week 28) and each check-up on its day are normal plan items (source `preg`), so reminders, late ticks and the score work as for any other item. Ending pregnancy mode switches them off and keeps their history.
- 50.7 Labour mode shows from week 37 on the pregnancy home; the page itself opens at any week so an early labour is not locked out.
- 50.8 Family: she makes a code per person (up to 4). The member sees week and due date, check-up dates and his own tasks when she leaves those on; weight and BP only if she switches them on; symptoms, mood, movement counts and notes never. Danger signs and 999 are always shown to the member.
- 50.9 After birth: one tap "The baby is born" makes the child profile (the same one Growth and vaccines uses), switches to the postpartum view, adds check-ups on days 1, 3, 7-14 and 42, and starts the baby log (feeds, nappies, sleep). Low mood on 3 days in a row shows the safety card. The birth-spacing note is off until she turns it on.
- 50.10 "This pregnancy has ended" turns everything off quietly, with no celebration or question about why; she chooses whether the notes are erased.
- 50.11 Privacy: nothing from pregnancy goes to circles, leaderboards, share cards or the AI helper. The data export includes the new tables; deleting the Health area or the account removes them, the family codes and the plan items.
- 50.12 Content: 39 week notes (weeks 4 to 42, sizes compared to familiar Bangladeshi fruit and objects) and about 75 guide rows were written for this build from WHO, DGHS, NHS and ACOG guidance. Source links carry `checked: null` and the rows have no reviewer date: a doctor must review them before public release. Faith notes are stored as REVIEW and stay hidden until a faith reviewer publishes them.
- 50.13 Not in M50: illustrations of the baby per week, a PDF of the visit summary (it is a screen to show the doctor), Ramadan fasting choices on screen (the field is stored), partner notifications by push.

## M52 faith stories, trips as a team, needs-based menus, final integration (Master Part H)
- 52.1 Stories of good people: table FaithStory (virtue, title, body, lesson, optional small action, reference, reading minutes) and StoryRead. First set: 4 stories from history for everyone (Vidyasagar, Begum Rokeya, Haji Muhammad Mohsin, Jagadish Chandra Bose) and 8 from the faiths' own sources (3 Islam, 2 Hinduism, 2 Buddhism, 2 Christianity), each with its reference.
- 52.2 Review gate: the app serves PUBLISHED rows only. The 8 faith stories and the 9 faith sayings are stored as REVIEW and stay hidden until a faith reviewer publishes them in Admin (publishing records who and when). History stories and general proverbs are published but carry no reviewer date; a reviewer should still read them. Nothing is written by the AI helper at run time.
- 52.3 Today's story: unread first, the same story all day, from the person's own faith plus the general set; a person with no faith chosen gets the general set. "Add to today" puts the small action in the day list for that day only.
- 52.4 Wisdom card: one saying a day for the person's situation, in this order: sick, pregnant or after birth, recovery mode, exam within 7 days, three or more items missed yesterday, otherwise general. It can be shared with the existing share-card studio (card type VERSE).
- 52.5 Listening uses the phone's own text-to-speech; recorded audio can be added per story later (field audioUrl).
- 52.6 Trips: planning, members, leader, fund, contributions, split and settlement were built with Figma 77-86. M52 adds travel mode: on the dates of a trip the person is a member of, prayer times are worked out for the destination, exercise items rest (not missed), and Home shows the trip day. Medicine times are not shifted, because every place in the catalog is in Bangladesh (one time zone); trips abroad need a time-zone field first.
- 52.7 Needs-based menus: besides the eligibility rules of M53 (which switch whole modules off), a module the person has no use for yet (no medicines, no trip, no children, no faith chosen, pregnancy not possible) moves under "More, when you need it" in My modules, so a first medicine or trip can still be added.
- 52.8 Five personas: Admin → QA and verify → Five personas rebuilds five test accounts (persona-office, -homemaker, -pregnant, -student, -retired @test.dayscore.app), fills 30 days and runs 58 checks on modules, rules, plan and content. The result is saved in the run log.
- 52.9 Part H.2: Kid Mode, parent controls and child tasks were already built in Phase 3 (M38). They are left as they are behind their own feature switches; nothing new was added to them. Turning them off for the main app is the owner's choice in Feature control.
- 52.10 Not in M52: Part H.6 (the user's own categories and bazar items) is not in the milestone table for M52; FinCategory already allows a user's own categories, the rest (hide a default, sub-categories, own bazar items, move entries on delete) is open. Festival theme accents beyond Ramadan, Gita / Dhammapada / Bible reading plans, and recorded story audio are also open.

## H.6 — Own categories and items (built after M52)

| # | Decision | Why |
| --- | --- | --- |
| H6.1 | `FinCategory` keeps its name (the PRD calls it `TxnCategory`) and gains `kind` (MONEY or BAZAR), `parentId` and `color`. Bazar groups live in the same table. | One merge rule and one admin page for all pick lists. |
| H6.2 | A person's change to a default (hide, order, icon, colour, own name) is a `UserCategoryPref` row. The admin row is never changed. | PRD: admin defaults stay for everyone. |
| H6.3 | Two levels only: a sub-category cannot have its own sub-category. | Keeps pickers to two chip rows. |
| H6.4 | Budgets and report slices count a sub-category under its parent. | A budget on "Food" should see "Eating out". |
| H6.5 | Only own categories can be deleted; a default is hidden. "Other", "Other income" and the bazar "Other" cannot be hidden because moved entries land there. | Nothing is lost. |
| H6.6 | Voice entry is not built in the app, so "learns the user's own words" is done on the note field: the typed note picks the category from the person's own names, then from notes they used before. | Same learning, works today without a microphone. |
| H6.7 | Limits (100 categories, 500 items) and the unit list are the admin setting `money.ownLists`. | PRD: limits set in admin. |
| H6.8 | A staple picked from search becomes the person's own item, so it shows in the "প্রায়ই" chips. | One "often" list from one table. |
| H6.9 | Family wallets keep their own fixed category list for now; own categories apply to the personal book only. | Family money uses a separate table with string categories; sharing custom names needs a family-level design. |
| H6.10 | Fixed: the budget screen sent `planned` while the server read `amount`, so a budget saved in the app showed ৳0 planned. The server now accepts both. | Found while testing budgets on own categories. |

## E.6 and E.2b leftovers — level offers and the battery guide

| # | Decision | Why |
| --- | --- | --- |
| L.1 | Levels (শুরু, নিয়মিত, এগিয়ে) are kept per area in the profile settings. "Up" adds one catalog item the person picks; "down" pauses one item they pick; "keep it as it is" changes nothing. | PRD: the user always chooses. |
| L.2 | Any answer rests that area's question for 14 days. No "up" offer at the top level. | The same card every morning would be nagging. |
| L.3 | A medicine is never offered as a next step. | Medicines come from a doctor, not from a level. |
| L.4 | The level card is not shown on Home while the "know you better" banner is still there. | One ask at a time. |
| L.5 | "Late" is measured on the phone: a reminder whose time passed more than 10 minutes ago and is still waiting in the phone's alarm list. Counted at most once an hour; at two the Home card for the battery guide shows until the guide is opened once. Android only. | No server can see when a local alarm rang. |
| L.6 | The guide explains the steps per phone maker and opens the app's settings page. It does not request the "ignore battery optimisation" permission. | Google Play restricts that permission and can reject the app for it. |
| L.7 | QA and persona test accounts are created with a verified email. | They could not sign in to the app past the email-code screen. |

## Print and text check leftovers

| # | Decision | Why |
| --- | --- | --- |
| P.1 | PDFs are made on the phone from a picture of the sheet the app drew (ui/pdf.dart), cut into A4 pages on plain rows. No PDF library. | Bangla text, the faith theme and the companion come out exactly as on screen; a text PDF would need Bangla shaping. |
| P.2 | The week chart to print (/diet/print) lists only days that have a plan. | Days already gone have nothing to print. |
| P.3 | The pregnancy summary sheet for the doctor has PDF and picture buttons. | G "a summary to show the doctor". |
| P.4 | tools/lint-strings.py reports text handed to a widget without t('English', 'বাংলা'); it runs inside the server test suite (strings.spec.ts). Six accepted exceptions are in tools/strings-baseline.json. | L.2 admin:coverage string rule. |

## Small items — settings drafts, popup animations, dish photos

| # | Decision | Why |
| --- | --- | --- |
| S.1 | A setting can be saved as a draft (table SettingDraft). Only SUPER_ADMIN, ADMIN and QA_TESTER accounts get the draft value from `/config` on their own phone; everyone else keeps the live value until "Publish draft". | J.11 "preview before it goes live", without a second server. |
| S.2 | Saving a setting live removes its draft. One draft per setting. | Two pending versions of one value would be confusing. |
| S.3 | A popup's media link ending in `.json` or `.lottie` plays as a Lottie animation (package `lottie`). With "reduce motion" on, the first frame is shown still. | J.11 popups; accessibility rule in Part A. |
| S.4 | Dish photos are added by an admin (Admin → Dish photos). The server crops to a 640 px square WebP and keeps it in the uploads volume; the diet chart shows it and falls back to the food group icon. | Small files for slow phones; no photo is shipped that we do not have a licence for. |
| S.5 | No stock or AI food pictures were added by the build. | Pictures must be ones the owner owns or licensed. |

## The rest — family categories, reading plans, festival accents, voice entry

| # | Decision | Why |
| --- | --- | --- |
| R.1 | A family's own categories live in the family's settings (own, hidden, renamed); no new table. The owner and the adults allowed to manage can change them. | H.6: a user's changes also apply "to a family wallet they share"; one small list per family. |
| R.2 | bazar, pocket, savings and other cannot be hidden: the app writes entries with them itself. A standard category is hidden, never deleted; an own one is deleted and its entries, bills, requests and budget lines move to another category. | Totals never change by tidying the list. |
| R.3 | Reading plans list only the person's own faith (a plan already started stays). Quran plans were listed to everyone before. | A person should not be offered another faith's scripture plan. |
| R.4 | Gita, Dhammapada and Gospel plans show the day's chapter by number and traditional name only. No scripture text or translation is shipped; the person reads from their own book. | No licensed translation is in the project, and scripture text needs a faith reviewer. |
| R.5 | New plan "Luke in 30 days" (24 chapters, the six longest over two days). A started plan adds one daily task after dinner; marking today's reading ticks it; the last day closes both. | Part J: "30-day Gospel plan", "reading plans as Today tasks". |
| R.6 | Festival accent: only a festival of the person's own faith or a national day; a faith festival wins over a national day, and a long season (Ramadan) only shows when nothing else falls on the day. | H.3; nobody is greeted for another faith's festival. |
| R.7 | Days of remembrance (21 February, Ashura) are SOLEMN: a quiet line, no festive colour. | They are not celebrations. |
| R.8 | Only the accent tokens change for the day; the faith colour and text colours stay. Greeting, colour and icon per festival are the admin setting `festival.accents`. Not applied with high contrast on. | Readability, and admin control (Part L). |
| R.9 | Voice entry: the phone's own speech recognizer makes the text (package speech_to_text); no audio leaves the phone. A rule parser (no AI) turns one line into money, water, mood, bazar item, to-do or note; nothing is saved before the person taps Save. | Part J 20; private and works without the AI key. |
| R.10 | Voice entry is free and on by default (key home.voiceEntry); the PRD row that calls it premium can be applied in Admin → Features. | The owner decides pricing. |

## Three more — pregnancy fasting, trips abroad, push backup

| # | Decision | Why |
| --- | --- | --- |
| T.1 | Pregnancy → fasting screen: her choice (fasting, not now, will ask the doctor), a "listen to your body" card that links to the danger signs, and a private list of missed days (up to 60). The app gives no ruling and no medical verdict; a faith note shows only after a faith reviewer publishes it. | Part G: "fasting is the woman's and her doctor's decision, with a reviewed note and a missed-fast tracker if she chooses". |
| T.2 | The list is never shared with family members. | Sensitive; the share settings do not cover it. |
| T.3 | A tour to a known place abroad (travel-places.ts: 35 places, Bangla and English names) stores that place's time zone and coordinates. While the place's own date is inside the trip, "today", "now", reminders and prayer times follow the place; at home nothing changes. A zone can also be sent by hand (`timezone`). | Part J 20.7; a day planned on Dhaka time is wrong in Makkah or London. |
| T.4 | Routine times stay wall-clock times (wake 06:00 is 06:00 there). Screens that read the profile directly (cycle, kids) keep the home zone during a trip. | Smallest safe change; those screens work per day, not per hour. |
| T.5 | Push backup: Firebase is started on the phone only after admin saves the push keys; the app gets the public start values from the server (`/loop/push/config`), so no `google-services.json` and no rebuild. | Owner rule: keys are entered in admin and the feature then works. |
| T.6 | Every 2 minutes the server looks at people whose phone registered for push and has not refreshed its local schedule for 24 hours, and sends only critical reminders (medicines, prayers) as high-priority notification messages, once per reminder per day (kept in memory). | E.2b point 4. A server restart can repeat one reminder; a table was not worth it. |
| T.7 | iOS push needs an APNs key in Firebase and the iOS app id; not set up. | No iOS build yet. |

## Pregnancy extras and iOS Live Activity

| # | Decision | Why |
| --- | --- | --- |
| U.1 | The husband or mother who joined gets a message (inbox, and phone push when the push keys are saved) on three events: the contraction timer reaches the "go to the hospital" rule, a coming check-up date is added or changed, the birth is recorded. | These are the moments a family member has to act. |
| U.2 | New share switch "Messages on their phone" (`share.alerts`), on by default; she can switch it off. Check-up messages also need "Check-up dates" on. Feature key `pregnancy.familyAlerts`. | She chose to invite them, and the default set already shares week, visits and tasks. |
| U.3 | The words never carry anything from her logs: the "go" message has no counts or minutes, a visit message has only the date. | PRD: family never sees symptoms or logs unless she shares them. |
| U.4 | Quiet gaps: "go" once in 6 hours, the same check-up date once an hour, birth once. A failure to send never breaks her own screen. | No repeated alarms while she keeps timing. |
| U.5 | No day-before check-up reminder for the family yet. | Needs a daily job; left out. |
| U.6 | Weekly baby pictures: admin uploads one picture per week (Admin → Weekly baby pictures; 640 px square WebP in `UPLOAD_DIR/weeks`, public at `media/w/<week>.webp`). Without one the app keeps the baby icon. No pictures are shipped. | Pictures must be ones the owner owns or licensed, and a doctor should check each fits its week. |
| U.7 | iOS Live Activity: the app (channel `app.dayscore/live`, `lib/core/live.dart`) starts a Lock Screen card for the open item with the nearest deadline, with a system-drawn countdown and up to three next items; it ends when nothing is open or on sign-out. Feature key `loop.liveActivity`. | PRD E.2d point 2. |
| U.8 | The widget code is in `ios/LiveTask`, but the Xcode target is not added to the project; `ios/LiveTask/README.md` has the steps. | A target can only be added safely in Xcode on a Mac. The Swift code has never been compiled. |
| U.9 | With the app closed the card does not move on to the next item; after the deadline it shows "Time passed. Open DayScore." | Moving on by itself needs ActivityKit push from the server, not built. |
