# DayScore Android (Kotlin) — app plan and design

Live copy for review: https://claude.ai/artifact/YDBUC4YhXo9k7dsgVfmYRu

20 Dec 2026 · for Mahedi Hasan · status: draft for review

## 1. Why we are doing this

The Flutter app has every feature, but people cannot find them. It has 234 screens and the Figma file draws about 86, so about 150 screens were built with no design and look and behave differently. Several features live in two or three places. For anyone whose faith is not "general", Home turns into a religious home page.

The goal is one native Android app, written in Kotlin, that:

- keeps **every feature** the Flutter app has, on the **same backend and admin**;
- is easy to find your way around: anything within 3 taps of a tab, one place for each thing, and search everywhere;
- looks like the Figma (TRR1DXoYT0gwZytTvUL6sX) on every screen, including screens Figma never drew;
- treats faith as something a person **chooses to follow**, never the default;
- is as small as possible (target: under 10 MB download) without giving up design quality.

### Non-goals

- iPhone. Android only (owner's pick, 20 Dec). An iPhone app would be separate work later.
- New product features. Scope is what the Flutter app and the PRDs already have.
- Rebuilding the backend or the admin. Only the small backend changes in section 9.

### Anti-goals (a failure even if it "works")

- A user with no interest in religion sees prayers, faith colours or faith tasks without asking for them.
- The same thing (for example "medicines" or "budget") reachable from two screens that look or behave differently.
- A screen that has no Figma design.
- Losing a feature that exists in the Flutter app today.

## 2. Rules every screen follows

1. **One home for each thing.** Every feature has exactly one screen. Other places link to it; they never copy it.
2. **Hubs.** Each life area (Fitness, Food, Health, Money, Faith, Mind, Family, Lists, Trips) has one hub screen with the same layout: a summary card at the top, a "today" section, and the area's tools as tiles. Inside a hub, tabs at the top separate its parts (never more than 4 tabs).
3. **Show only what fits.** Areas the person doesn't use are hidden (the server's eligibility rules already decide this: no pregnancy for men, no kids area without children, no faith unless followed). "Features I use" in Profile turns areas on and off by hand.
4. **Quick add** (+ button on Home and Plan): task, expense, water, medicine taken, mood, note.
5. **Search** on Home and Plan finds screens, tasks, notes, transactions, Quran, duas.
6. **Back** always returns the way you came; sheets close first.
7. **Every notification opens the exact screen** it is about.

## 3. Faith (owner's rule)

- **Home is the same for everyone.** There is no Faith Home any more.
- In onboarding the person is asked whether they want to **follow religious routines**. The default is "not now". They can turn it on any time from the Faith card on Home or from Profile → Features I use.
- **Faith tasks are not in the main task list.** When someone follows faith, Home shows a **Faith card** under today's tasks: the next prayer or ritual with its time, today's faith tasks with ticks (for example 3 of 5 done), and "Open Faith".
- **Scoring:** faith tasks the person follows count toward the day score like any other task. If they don't follow faith, faith never affects the score. *(My call; tell me if followed faith tasks should count as a bonus on top instead.)*
- **Faith colours and patterns** (the F1–F4 Islam/Sanatan/Buddhist/Christian themes, male and female) are used only inside the Faith space. The rest of the app has one look for everyone. *(My call.)*
- The Faith space keeps everything it has today, for the person's religion only: prayers or rituals, today's message, lessons and library, stories, Quran with reader, listen, search and saved, duas, dhikr, qibla, qada, Hajj and Umrah, reading plans, festivals, hifz, and faith settings.

## 4. Navigation

Five tabs from the Figma (the owner picked these on 14 Dec): **Home · Plan · Companion · Report · Profile**, on the Figma full-width bar.

```
HOME (today)                    PLAN (your life)               COMPANION
├ Greeting · bell · search      ├ My routine (timeline)        ├ Chat (tab root)
├ Score card + streak           ├ Area tiles:                  ├ Companion profile
├ "Now" card (next item,        │   Fitness · Food · Health    ├ Motivation room
│  countdown)                   │   Money · Mind & Focus       ├ Bad day support
├ Mood row                      │   Lists · Family · Trips     └ Community
├ Today's tasks (main only)     │   Faith (if followed)            (Feed · Circles · Chats)
├ Faith card (if followed)      ├ Manage tasks
├ Banners: missed items,        └ + quick add
│  sick day, festival
└ + quick add                   REPORT                         PROFILE
                                ├ Score & streak               ├ You (edit profile)
                                ├ Calendar history             ├ Family & kids
                                ├ Weekly review                ├ Features I use
                                ├ Goals (month, year)          ├ Premium
                                ├ Insights                     ├ Settings (one screen,
                                ├ Health readings              │  sections)
                                └ Achievements                 ├ Help · About
                                  (badges, levels,             └ Sign out
                                   milestones, journey)
```

Why Plan holds the life areas: the Figma already puts Money under Plan, and putting every "doing" area in one tab means a person only has to remember one place. Family is reachable from Plan (household work: chores, bazar, family money) and from Profile (members and children's records) because both are the same hub screen, not two copies.

## 5. Screen map: what merges into what

About 234 Flutter routes become about 110 screens. The left column is the Flutter routes; the right is the new screen.

### Start and account
| Flutter routes | New screen |
| --- | --- |
| /splash | Splash (session restore, update check) |
| /welcome | Welcome |
| /signin, /auth/phone | Sign in (email + password, phone code, Google on one screen) |
| /signup | Create account |
| /verify, /verify-email, /auth/otp | Enter code (one screen for email and phone codes) |
| /forgot | Reset password |
| /onboarding, /life, /survey, /areas, /personas | Onboarding chapters (resumable), Life analysis, Approve routine; the life survey is re-run from Profile |

### Home
| Flutter routes | New screen |
| --- | --- |
| /home + Faith Home (F1B–F4B) | Home (one for everyone) |
| /task/:id, /habit/:id | Task detail (habits are tasks) |
| /mood, /mind/history | Mood check-in sheet; history lives in Mind |
| /inbox | Notifications inbox |
| /search | Search |
| /room | Motivation room |
| /close-day, /day/wrap-up, /review | Night check-in (always dark) |
| /sick | Sick-day care |
| /festivals | Festival banner → Faith or Home event sheet |

### Plan
| Flutter routes | New screen |
| --- | --- |
| /plan, /routine, /routines, /plan/builder | My routine (timeline; edit blocks) |
| /tasks/manage, /task/new, /routine-templates | Manage tasks + Task editor (one editor for new and edit; templates are a tab in Manage) |
| /todo, /todos, /notes, /note, /reminders | **Lists** hub: To-do · Notes · Reminders |
| /programs, /programs/:id, /program-wizard, /fitness, /workouts, /exercises, /steps, /run, /gym, /gym/setup, /skincare | **Fitness** hub: Programs · Gym · Steps & run; program setup wizard; program detail |
| /play/:slug, /fitness/session, /gym/session | Session player (one player for all) |
| /exercise/:slug, /activity/:slug | Exercise detail |
| /food, /food/log, /food/add, /food/library, /food/item/:id, /food/check, /water | **Food** hub: Today (meals + water) · Meal plan · Diet chart · Food check; food item sheet |
| /meal-plan, /meal/pick | Weekly meals + meal picker |
| /diet/*, /diet/setup | Diet chart (setup, body, rules, print in one flow) |
| /health, /me/health, /me/health/plan, /health/log, /safety, /health/care | **Health** hub: Medicines · Visits · Readings · My conditions; safety numbers and caregiver as tiles |
| /meds, /medicines, /health/medicines/*, /health/prescriptions/* | Medicines list, Add medicine (photo), Medicine detail (prescriptions attach to it) |
| /visits, /health/visits/* | Doctor visits list + visit editor |
| /health/cycle | Cycle (women who turn it on) |
| /pregnancy/* (9 routes) | Pregnancy hub: Home · Trackers (kicks, contractions, labour) · Care (visits, plan, food, fasting) · Family |
| /mind, /mind/support, /bad-day, /focus, /study, /study/timer, /sleep, /lesson | **Mind & Focus** hub: Mood · Focus (one timer for study and focus) · Sleep · Support |
| /finance, /money, /finance/* (20 routes), /bazar | **Money** hub: Overview · Transactions · Budget & bills · Savings & debts; Add money; Reports (one screen, month picker); Wallets, Categories & items, Recurring, Occasions, SMS import, Market prices, Zakat (Islam only) as tools |
| /family/*, /chores, /kids/*, /teen | **Family** hub: Members · Household (chores, bazar, family money, pocket money, requests, settle) · Children (growth, vaccines, milestones, study, rewards, controls) |
| /kid-mode/* | Kid Mode (separate locked space, unchanged) |
| /trips/* | Trips (own green theme and TourNav, unchanged scope) |

### Companion
| Flutter routes | New screen |
| --- | --- |
| /companion, /companion/profile, /companion/limit | Chat, Companion profile, limit sheet |
| /feed, /community, /community/new | Community → Feed, New post |
| /friends, /invite, /people | Friends (invite inside) |
| /groups, /circles, /circles/*, /leaderboard | Circles (groups and circles are one thing; leaderboard inside a circle) |
| /chats, /chat/:id | Chats, Conversation |

### Faith (only for people who follow it)
| Flutter routes | New screen |
| --- | --- |
| /faith, /verse, /reflection, /faith/lesson/today | **Faith** hub: Today (prayers or rituals, today's message, lesson) |
| /faith/learn, /faith/learn/:id, /faith/articles, /hadith, /stories, /stories/:id, /guide/:id, /articles/:id | Learn (library, stories, articles, step lessons) + article reader |
| /quran/* (8 routes) | Quran: index, one reader (surah, juz, page modes), listen, search, saved |
| /duas, /dua-book, /dhikr | Duas & dhikr |
| /qibla, /qada, /hajj-umrah/*, /reading-plans, /hifz, /festivals | Faith tools |
| /prayer-settings | Faith settings (inside Faith) |

### Report
| Flutter routes | New screen |
| --- | --- |
| /report, /insights, /score | Report (score, streak, insights) |
| /history | Calendar history |
| /review/week | Weekly review |
| /goals | Goals |
| /progress, /achievements, /badges, /levels, /milestones, /journey | Achievements (badges, levels, milestone path) |
| /share-cards | Share card sheet (from any score or achievement) |

### Profile
| Flutter routes | New screen |
| --- | --- |
| /profile, /me, /profile/edit | Profile, Edit profile |
| /modules | Features I use |
| /settings, /settings/appearance, /settings/times, /notification-settings, /me/accessibility, /devices, /battery-guide | Settings (one screen with sections; notifications and day times open as sub-pages) |
| /privacy, /me/privacy, /data | Privacy & data |
| /premium, /subscription, /checkout | Premium (plans, checkout, manage) |
| /org, /org/:id | Organisation (only for org members) |
| /dates, /me/coach | Important dates; coach (only when assigned) |
| /help, /about, /soon, /off | Help, About, "coming soon" and "turned off" states |

## 6. App lifecycle

**First run:** Splash → Welcome → Sign in or Create account → Enter code (if email verification is on) → Onboarding chapters (one question per screen, progress bar, can stop and resume) → "Follow religious routines?" (default not now) → Life analysis → Approve your routine → Notification permission (with the reason shown first) → Home with a short 3-step tour.

**Every day:**
1. Morning: the server builds today's plan; Home shows the "Now" card and today's tasks.
2. During the day: reminders open the exact item; ticking updates the score at once (works offline and syncs later).
3. Missed items move to the Motivation room at the end of their time slot (Home banner).
4. Evening, 30 minutes before sleep: Night check-in (day summary + tomorrow's changes).
5. Weekly: Weekly review on the user's chosen day.

**App states handled everywhere:** loading (skeleton), empty (illustration + one action), offline (cached data + "saved, will sync"), error (retry), feature turned off by admin ("turned off" page, never an error), session expired (sign in again, return to the same screen), forced update (from the server's app.version), app lock (PIN or fingerprint on resume), Kid Mode (only child screens until the parent's PIN).

**Android process rules:** survives rotation and process death (saved state per screen), reminders survive reboot and work without internet (local alarms scheduled from the plan, push as backup), battery-saver guide shown only if reminders were delayed.

## 7. Look and feel

- Tokens, type and components from the Figma "04 · Design System" page: Anek Bangla for headings and big numbers, Hind Siliguri for body, Lucide icons, the purple brand colour, soft cards, the companion character art.
- Light and dark mode. Bangla first, English second.
- Screens Figma never drew are designed in the new Figma file from the same components before they are built (the PRD's "nearest pattern" table, Part D.8, is the starting point).

## 8. How it gets built (my calls)

- **Kotlin + Jetpack Compose**, one activity, Material 3 themed with the Figma tokens. Type-safe Compose navigation with a deep link for every screen.
- **Network:** Retrofit + OkHttp + kotlinx.serialization against `https://dayscore-api.gamesyap.com/v1`. Same tokens and endpoints the Flutter app uses.
- **Offline:** Room for the cached day plan and an outbox of writes; WorkManager syncs.
- **Images:** Coil, served from the backend's media library. Illustrations as WebP.
- **Fonts:** Google downloadable fonts (Anek Bangla, Hind Siliguri), so they add nothing to the download.
- **Push:** Firebase Cloud Messaging (the project and keys already exist).
- **Audio:** Media3 for Quran listening and guided sessions.
- **Medicine photo text:** ML Kit text recognition through Google Play services (the model is not bundled, which keeps the app small).
- **No dependency-injection framework**; plain constructor wiring.
- **Size:** R8 full mode, resource shrinking, Android App Bundle, only bn and en resources. Target under 10 MB (Flutter today: 47 MB).
- **Supports** Android 7.0 (API 24) and up, targets the newest Android.
- **Folder:** `kotlin-app/` in the same repo, next to `app/` (Flutter stays untouched). On the PC: `...\lifestylemobileapp\dayscore\kotlin-app`.
- **App id:** same `app.dayscore` and the same signing key, version 2.0.0. The Kotlin app installs as an update over the Flutter app (people sign in once more). *(My call.)*

## 9. Backend changes needed (small)

1. **Faith opt-in:** a `followFaith` setting on the profile (default off for new users; existing users with a faith already chosen keep their faith tasks but get asked once).
2. **Home payload:** faith tasks returned in their own `faith` section, not in the main task groups.
3. **Score:** faith tasks count only when `followFaith` is on.
4. **App version:** the admin's version check gets a separate entry for the Kotlin app so forced updates can target it.

Everything else (762 endpoints, admin, feature switches, eligibility, popups) is reused as it is.

## 10. Order of work

Each wave: design the screens in Figma → owner reviews → build → test on an emulator → APK for the owner's phone.

| Wave | Figma + build | APK shows |
| --- | --- | --- |
| 0 | New Figma file (foundations, components, the full screen map). Kotlin project, theme, components, network, sign in, tab shell | Sign in and an empty shell |
| 1 | Onboarding, Home, tasks, score, My routine, reminders, night check-in, motivation room, backend faith changes | The daily loop working end to end |
| 2 | Companion chat, Faith space, Report | Chat, faith for followers, reports |
| 3 | Health, Food, Fitness, Mind & Focus | All health and fitness areas |
| 4 | Money, Lists, Family, Kids, Kid Mode | Money and family |
| 5 | Community, Trips, Premium, Profile and Settings, offline polish, size and speed pass | The complete app |

## 11. Approaches considered

- **Kotlin Multiplatform (Android now, iPhone later)** vs **Android only**: owner picked Android only.
- **Extend the existing Figma file** vs **a new Figma file**: new file, built from the existing file's design system, so the new screen map is clean and the old frames stay as reference.
- **Keep the PRD's tab contents as they are** vs **life areas under Plan**: life areas under Plan, because the PRD scattered Money, Family and Trips under Profile and Community under Companion, which is part of why things are hard to find.

## 12. Left to the builder

- Exact component names and the token file layout.
- Which Flutter screens' small behaviours to copy one-to-one (they are the reference for behaviour; the Figma is the reference for look).
