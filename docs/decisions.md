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
