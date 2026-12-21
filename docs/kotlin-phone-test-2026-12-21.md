# Kotlin app: real-user test on the phone, 21-22 December 2026

Phone: Realme, 720x1600, Bangla first. App: `app.dayscore.preview` ("DayScore 2"). Branch `claude/project-thread-5xdafx`.

The test accounts lived on a local copy of the server on the PC, reached over the cable-free debug link. No test account was made on the live server.

## Result

- 94 findings: 22 blockers, 47 should fix, 25 polish. All 94 are fixed in the code.
- Every page the app can reach was opened on the phone and looked at in screenshots: about 100 screens, tabs and forms. Phone-number sign-in was not, because it is switched off.
- App unit tests pass. All 38 server test files pass.
- The live server still runs the first deploy. Findings marked "server" below work there only after a second deploy.

## Personas

| Persona | Checked |
|---|---|
| Muslim, follows | Sign-up, six onboarding steps, every tab, hub, tool and setting |
| Muslim, does not follow | Home has only a small invite that can be closed, no faith tasks, faith not in the score, no prayer alerts |
| Hindu | Sign-up, onboarding, Home, Faith space, counter, festivals, learn |
| Christian | The same, plus period cycle, pregnancy, birth, child |
| Buddhist | The same as Hindu |
| Prefer not to say | Home, Plan, Profile and notification settings show nothing religious except the small invite |

## Notifications

| Check | Result |
|---|---|
| Permission asked in onboarding | Works |
| Task reminder at its time, app closed | Rang on the minute |
| Done, In 10 minutes, Not today | Each works. Triggered through the app's own handler in a temporary test build, not by a finger on the notification |
| Prayer alerts | One per prayer, no double ring. All removed when faith is off, all back when it is on |
| Follow-up reminders | Kept after a refresh (needs the second deploy on live) |
| Restart of the phone | Not tested |
| "Send me a test notification" from the server | Not tested: it needs a sign-in on the live server by the owner |

## Not done, and why

- **Second live deploy.** Not approved yet. Without it, on live: period tracking says "not available" to women (71), child vaccines and growth stay closed (47), a task close after an earlier one may not ring (49), follow-ups can be lost (48), older app copies can overwrite settings (39), diet chart ignores the chosen gender (72), gym time is too long (78), the night greeting is wrong (86), and the 7-day figure on Home can differ slightly from Report (91).
- **Real push from the live server.** Needs the owner's own sign-in.
- **Privacy download.** The server returns the data; saving the file on the phone was not driven.
- **Content for Hindu, Christian and Buddhist users is thin** (two learn items each). This is a content decision.
- **"যাচাই চলছে" under hadith** stays until someone checks the texts.

## All findings

| # | Screen | What happened | Severity | Status |
|---|---|---|---|---|
| 1 | Sign up (and other brand pages) | Keyboard opens and the big picture stays, so email/password fields sit behind the keyboard | should fix | fixed |
| 2 | Onboarding 4 (your day) | Wake/sleep times show ৬:৩০ and ১১:০০ with no সকাল/রাত | should fix | fixed |
| 3 | Onboarding 5 (starter tasks) | Text says start small, but 12 tasks are already picked | polish | fixed |
| 4 | Home "now" card | Main button text cut: "করে ফে…" instead of "করে ফেলেছি" | should fix | fixed |
| 5 | Home score card | Brand-new user at 0 sees celebrating companion + "congratulations for trying" | polish | fixed |
| 6 | Home faith card | Prayer chips cut ("ফজরের …") and show "–" instead of the prayer time | should fix | fixed |
| 7 | All task times | 12-hour times without সকাল/দুপুর/রাত (২:৩০ is unclear) | should fix | fixed |
| 8 | Every pushed screen | Top bar drawn under the status bar: back and edit overlap the clock, and the edit button cannot be pressed at all | blocker | fixed |
| 9 | Task detail | Back button's screen-reader label is English "Back" in Bangla | polish | fixed |
| 10 | Report trend card | First day shows "+১৭%" badge beside "you will see a trend after two days" | polish | fixed |
| 11 | Money > overview | Empty text says "add with +" but the page has no + button | should fix | fixed |
| 12 | Every list tab (add button) | Bangla word order wrong: "যোগ করুন লেনদেন", should be "লেনদেন যোগ করুন" | should fix | fixed |
| 13 | Money report | Months shown raw: "2026-10", "07" instead of অক্টোবর | should fix | fixed |
| 14 | Opening a link/notification | App could open twice and the hidden copy took the link; now one window only | should fix | fixed |
| 15 | Health > Care | Male user is offered period tracking | polish | fixed |
| 16 | Money > overview | Negative balance reads "৳-২৫০"; should be "-৳২৫০" | polish | fixed |
| 17 | Food > today | "৮-এর ০ গ্লাস" is awkward Bangla | polish | fixed |
| 18 | Food > today | At 5:42 pm the meal picker still starts on lunch | polish | fixed |
| 19 | Mind > mood | "এখনো কোনো মন নেই" reads wrong; empty "নোট" heading | should fix | fixed |
| 20 | Mind > sleep | Shows "0.0 hours" average when nothing is logged | polish | fixed |
| 21 | Trips > new trip | Start date must be typed as YYYY-MM-DD; needs a date picker | should fix | fixed |
| 22 | Trips > places | Place photos are blank white boxes, no placeholder | should fix | fixed |
| 23 | Family > dates | Victory Day (16 Dec) still listed on 21 Dec as if ahead | polish | fixed |
| 24 | Money report > where it went | Uncategorised spending shown as "-" | should fix | fixed |
| 25 | Family > dates | A passed yearly day should sort after the nearer ones | polish | fixed |
| 26 | Exercise player | Step instructions were blank (only "1. 2. 3.") | blocker | fixed |
| 27 | Family money without a family | English server error and a useless "try again" | should fix | fixed |
| 28 | Pregnancy | Says "turn on from health profile" with no way to get there | should fix | fixed |
| 29 | All screens | About 390 server errors are English only and would show to a Bangla user | should fix | fixed |
| 30 | Family home | "Rahim Uddin ·" empty role; "Family cash box" in English; invite code cannot be shared | should fix | fixed |
| 31 | Sick care | "১তম দিন" is wrong Bangla; "স্ট্রিক" here but "ধারা" elsewhere | polish | fixed |
| 32 | Children, cycle, pregnancy forms | Dates typed as 2024-05-30 | should fix | fixed |
| 33 | Faith space | Scrolling text runs under the clock and status icons | should fix | fixed |
| 34 | Faith space | Today's word has doubled quote marks | polish | fixed |
| 35 | Duas, Hadith | Category chips in English: Wake, Intention, Quran, Character | should fix | fixed |
| 36 | Faith texts | Sources in English: "Qur'an 2:152", "Bukhari 1 · Sahih" | should fix | fixed |
| 37 | Next prayer card | "০ ঘণ্টা ৪২ মিনিট" should drop the zero hours | polish | fixed |
| 38 | Days ahead | The moon-sighting note repeats on every row | polish | fixed |
| 39 | Onboarding / any settings save | Choices (gender, follow faith, opt out) erased moments later: the reminder sync writes an old copy of the settings back | blocker | fixed in app; server fix waits for deploy |
| 40 | Every date picker | Calendar title, months and digits in English inside a Bangla app | should fix | fixed |
| 41 | Quick add > new task | No time can be set, so the task never reminds you | should fix | fixed |
| 42 | All number fields | Bangla digits from a Bangla keyboard are not turned into numbers in every form (phone, codes) | should fix | fixed |
| 43 | Reminders | A new or changed task is not scheduled until the app is reopened later, so near reminders never ring | blocker | fixed |
| 44 | Reminders | Alarm may be delayed by Android (5 min to 1 hour) | blocker | fixed |
| 45 | Time picker | Always starts at 7:00 AM instead of the coming hour | polish | fixed |
| 46 | Prayer reminders | Each prayer rang twice in the same minute (plan task + prayer alert) | should fix | fixed |
| 47 | Child page | Vaccines/growth/milestones say "closed for now" | blocker | fixed (server) |
| 48 | Reminders | After the main time, any refresh drops that task's follow-up reminder (server) | should fix | fixed |
| 49 | Reminders | A task within 15 minutes after an already-passed one never rings (server) | blocker | fixed |
| 50 | Gym session | Muscle names in English (legs, back) | should fix | fixed |
| 51 | Reminders | A snoozed reminder still rings after the task is done | should fix | fixed |
| 52 | Child page, bazaar list | Milestone types and units (kg, litre) in English; title does not name the child | should fix | fixed |
| 53 | Trip page | Days of a self-made trip are empty with no way to add a plan; "Left: 14" has no unit | should fix | fixed |
| 54 | Trip packing, money | Tapping the switch itself did nothing; empty white strip; leader told to "tell the leader" | should fix | fixed |
| 55 | Forms with a time/date | After picking, the keyboard jumped back over the Save button | should fix | fixed |
| 56 | Faith space, dark | Banner showed through the quote card; dark green text hard to read | should fix | fixed |
| 57 | Notification links to Home | Opened the last used tab instead of Home | should fix | fixed |
| 58 | App lock | No way in after a forgotten PIN; second PIN mismatch gave no reason; PIN stayed after log out | blocker | fixed |
| 59 | Profile | "1 days" in English | polish | fixed |
| 60 | Easier to use | Easy mode switch did nothing; "Companion" cut in the tab bar with big text | should fix | fixed |
| 61 | App lock | After switching the lock on, it never asked for the PIN until the app was fully closed | blocker | fixed |
| 62 | Sign in, sign up, reset | A Bangla keyboard turns the email into Bangla letters; app said "code sent" to it. No resend link; reset offered phone, which does not work | blocker | fixed |
| 63 | Privacy > phones | "Unknown device" in English; endless list | polish | fixed |
| 64 | Onboarding | The chosen gender (and "do not follow") was never saved: the page closed and cancelled the save | blocker | fixed |
| 65 | Faith space | Tasbih count of the last user on this phone shown to the next one | blocker | fixed |
| 66 | Faith (Hindu, Christian, Buddhist) | Crescent moon icon; "Reading plans" opens a closed page | should fix | fixed |
| 67 | Counter (Hindu, Christian, Buddhist) | Subhanallah / Arabic phrases and the title "Tasbih" shown to other faiths | blocker | fixed |
| 68 | Days ahead | Ramadan banner shown to other faiths | blocker | fixed |
| 69 | Faith space | "Days ahead" tile said only "Festivals"; now names the next one (Christmas, in 4 days) | should fix | fixed |
| 70 | Notification settings, period | "Prayer" wording for people of other faiths or none | should fix | fixed |
| 71 | Period cycle (women) | "Not available" for every woman, because the page only trusted the health profile, which the app never fills | blocker | fixed, needs server deploy |
| 72 | Diet chart | Chosen gender not used without a health profile | should fix | fixed, needs server deploy |
| 73 | Period cycle | Ten tips hid the daily log; energy 1-5 not explained; Latin digits in the setup | should fix | fixed |
| 74 | Pregnancy | Weight and blood pressure boxes crushed to zero width: nothing could be typed | blocker | fixed |
| 75 | Pregnancy | No way to say the baby is born or to stop | blocker | fixed, added both |
| 76 | Pregnancy | "১য় ত্রৈমাসিক" ordinals wrong; "Coming soon" on plan items; care tips cut at 120 letters | polish | fixed |
| 77 | Pregnancy danger sign | Warning shown twice, with English digits, and off screen at the top while she is at the bottom | blocker | fixed: pop-up at once, one card |
| 78 | Gym finish | Said 174 minutes: counted from when the page was opened | should fix | fixed, needs server deploy |
| 79 | Programs | "Daily Quran" offered to every faith; same flame icon on all | should fix | fixed |
| 80 | Sick care | "I am well now" was below the whole plan; plan showed hours already past | should fix | fixed |
| 81 | Program | Days as "SA, SU, MO"; "শেষ করুন" could be read as finish today | polish | fixed |
| 82 | Prayer alerts | Five alerts a day stayed scheduled after the person turned faith off | blocker | fixed |
| 83 | Tabs | Back from Plan, Report or Profile closed the app | should fix | fixed: goes to Home first |
| 84 | Whole app | After the Faith space the clock and battery icons could stay white on a light page | should fix | fixed |
| 85 | Prayer settings, day times | No place shown, "Dhaka" in English; empty meal times showed only a dash | polish | fixed |
| 86 | Home | After midnight the greeting said "Good morning" | polish | fixed (server) |
| 87 | Sick care | After "I am well now" the page still said exercise is paused | polish | fixed |
| 88 | Doctor visit, notes, quick note, today's thought | Text boxes allowed one line only, though the page asks for "one per line"; long notes could not be written properly | should fix | fixed |
| 89 | Doctor visit | An empty visit could be saved | polish | fixed |
| 90 | Doctor visit | A visit without a doctor showed an empty title; a failed save hid its message below the screen | polish | fixed |
| 91 | Home and Report | "7 days" showed 15% on Home and 31% on Report: Home counted the new, still empty day | should fix | fixed; exact match needs the server deploy |
| 92 | Signed out by the server | Old reminders and prayer alerts kept ringing for the last account | blocker | fixed |
| 93 | Sign-in kept on the phone | A short server error, such as a restart, signed everyone out | blocker | fixed, tested |
| 94 | Next person on the same phone | After a forced sign-out, the last person's saved pages and unsent changes stayed for the next one | blocker | fixed, tested |
