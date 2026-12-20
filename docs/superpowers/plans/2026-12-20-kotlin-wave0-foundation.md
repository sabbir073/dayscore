# Kotlin app, Wave 0 (foundation) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Kotlin + Compose Android app in `kotlin-app/` that signs in to the live DayScore API and shows the five-tab shell in the Figma look.

**Architecture:** One activity, Compose Navigation with type-safe routes. A small `ApiClient` on OkHttp + kotlinx.serialization (JSON as `JsonElement`, the same shape the Flutter app reads) with token refresh, an offline read cache and an offline write queue. `Session` holds the sign-in state as a `StateFlow` and drives the start destination. Plain constructor wiring through `AppGraph` (no DI framework).

**Tech Stack:** Kotlin 2.5, AGP 9.5.3 (built-in Kotlin), Gradle 9.9.4, Compose BOM 2026.12.00, Navigation Compose 2.10.2, OkHttp 5.5.1, kotlinx.serialization 1.13.0, Coil 3.7.0, Google downloadable fonts.

**Spec:** `docs/superpowers/specs/2026-12-20-kotlin-app-design.md`

## Global Constraints

- minSdk 24, targetSdk/compileSdk 36, applicationId `app.dayscore`, versionName `2.0.0`, versionCode 200.
- API base `https://dayscore-api.gamesyap.com/v1`; headers `x-platform: android`, `x-app-version: 2.0.0`, `accept: application/json`.
- Release: R8 full mode, `isShrinkResources = true`, `resourceConfigurations` bn + en only.
- Colours, type and radii come only from `ui/theme` tokens (copied from Figma variables `DayScore / Color` Light and Dark, text styles Display/H1/H2/Title/Body/Body Small/Caption/Label Button/Number Score).
- Bangla first: default locale bn, English as `values-en`... strings live in `values/strings.xml` (Bangla) and `values-en/strings.xml`.
- No hard-coded hex colours in screens.

## Review Focus

1. No internet on app start with a saved session: the app opens to the shell using the cached `/me`, not the sign-in page.
2. Access token expired mid-session: a 401 triggers one refresh and one retry; a failed refresh signs out once (no loop).
3. Two requests hitting 401 at the same time refresh only once.
4. Wrong password: the server's message is shown on the sign-in form, not a crash.
5. Rotating the phone on the sign-in form keeps what was typed.

---

### Task 1: Project scaffold and build

**Files:** Create `kotlin-app/settings.gradle.kts`, `kotlin-app/build.gradle.kts`, `kotlin-app/gradle/libs.versions.toml`, `kotlin-app/gradle.properties`, wrapper, `kotlin-app/app/build.gradle.kts`, `kotlin-app/app/proguard-rules.pro`, `kotlin-app/app/src/main/AndroidManifest.xml`, `MainActivity.kt`, `DayScoreApp.kt`.

- [ ] `./gradlew :app:assembleDebug` succeeds with an empty Compose screen.
- [ ] Commit.

### Task 2: ApiClient (TDD with MockWebServer)

**Files:** Create `core/net/ApiClient.kt`, `core/net/ApiError.kt`, `core/net/TokenStore.kt`, `core/net/ReadCache.kt`, `core/net/WriteQueue.kt`; Test `app/src/test/.../ApiClientTest.kt`.

**Interfaces (produces):**
- `class ApiClient(base: String, tokens: TokenStore, cache: ReadCache, queue: WriteQueue, http: OkHttpClient)`
- `suspend fun get(path: String, auth: Boolean = true): JsonElement` (falls back to cache when offline, throws `ApiError(offline = true)` when nothing cached)
- `suspend fun send(method: String, path: String, body: JsonElement? = null, auth: Boolean = true): JsonElement`
- `suspend fun sendOrQueue(method, path, body): JsonElement?` (null = queued)
- `suspend fun flush()`
- `val offline: StateFlow<Boolean>`; `var onSignedOut: (() -> Unit)?`
- `class ApiError(message: String, val status: Int? = null, val offline: Boolean = false, val code: String? = null): Exception(message)`

Tests: `get returns body and caches it`; `get offline returns cached`; `get offline with no cache throws offline ApiError`; `401 refreshes once then retries`; `concurrent 401s refresh once`; `failed refresh clears tokens and calls onSignedOut`; `error body message becomes ApiError message (list joined by newline)`; `sendOrQueue offline queues and flush sends in order`.

### Task 3: Session

**Files:** Create `core/session/Session.kt`; Test `SessionTest.kt`.

- `sealed interface AuthState { Loading; SignedOut; NeedsEmailCode; NeedsOnboarding; SignedIn(me: JsonObject) }`
- `class Session(api: ApiClient, tokens: TokenStore)` with `val state: StateFlow<AuthState>`, `suspend fun restore()`, `suspend fun signIn(email, password)`, `suspend fun signUp(name, email, password)`, `suspend fun phoneStart(phone): String?`, `suspend fun phoneVerify(phone, code)`, `suspend fun verifyEmail(code)`, `suspend fun sendEmailCode(): String?`, `suspend fun signOut()`.
- Device body: `platform = "android"`, `deviceName = "Android phone"`.
- `onboarded = me.profile.onboardingDone == true`; email gate when `me.emailVerified == false` and feature `core.auth.emailVerify == "ON"` (from `GET /config/features`, as Flutter).

Tests: restore with no token → SignedOut; restore with token and `/me` onboarded → SignedIn; not onboarded → NeedsOnboarding; signIn stores tokens.

### Task 4: Theme and core components

**Files:** `ui/theme/Tokens.kt` (Light/Dark colour sets), `ui/theme/Type.kt` (Anek Bangla + Hind Siliguri via Google Fonts provider, Figma sizes), `ui/theme/Theme.kt`, `ui/components/*` (PrimaryButton/SecondaryButton/GhostButton, AppBar, Card, TaskRow, Chip, SelectCard, ListRow, ToggleRow, StatTile, EmptyState, BottomBar).

- [ ] Compose preview + build passes. Commit.

### Task 5: Auth screens and navigation shell

**Files:** `nav/Routes.kt`, `nav/AppNav.kt`, `feature/auth/*`, `feature/shell/MainShell.kt`.

- Routes: Splash, Welcome, SignIn, SignUp, Code(target), Reset, Onboarding (placeholder), Main(tab).
- Start destination follows `Session.state`.
- Shell: five tabs Home, Plan, Companion, Report, Profile with Figma bar; Profile has Sign out.

- [ ] Build an APK; sign in with the demo account on an emulator or phone. Commit and push.
