# STATE â€” single source of truth on current code state

**Last updated:** 2026-07-02 by Claude, session 2 (Supabase project found DELETED → **CDX-001 EXECUTED: full data plane migrated to Firestore**; accent-theme fix shipped; `npx tsc --noEmit` = 0 errors)
**Next action owner:** Arham — deploy the updated Firestore rules (`npx firebase-tools deploy --only firestore:rules`), then device smoke.

## 2026-07-02 (Claude, session 2b) — CDX-001 DONE: data plane migrated Supabase → Firestore

Arham picked the Firestore path after the dead-project finding. The whole data plane now lives in Firestore under `users/{uid}/...`; Supabase is fully removed from the app.

- **New `src/lib/db.ts`** — the only data-access layer. Per-user subcollections: `food_logs`, `hydration`, `chat_sessions`, `favorites`, `weight_logs`. All range queries filter + sort on ONE field (`created_at`/`logged_at` ISO strings via `dayBounds()`), so **no composite indexes are ever needed**. Row shapes mirror `src/types/database.ts`, so screens render unchanged.
- **Hydration redesigned:** one doc per LOCAL day (`users/{uid}/hydration/{YYYY-MM-DD}`) with Firestore `increment()` — atomic, no update-vs-insert branch, no duplicate day rows, no silent 0-row no-ops. This permanently kills the "water count flickers back to 1" bug class.
- **Migrated call sites (11 files):** scan (log meal), create-meal (log + favorite), search (favorites list/add, quick log, combinations), Home (today logs, hydration ± with optimistic updates kept, 7d trends), chat (today stats, session fetch/create/persist/new-chat — sessions now fetch-latest + client-side expiry, no more write-inside-queryFn duplicating on retry), water, trends, calendar-log, achievements, profile (analytics + avatar), `notifications.ts` (meal check).
- **Avatars:** Supabase Storage → base64 **data URI stored in the profile doc** (picker `quality 0.3` + `base64:true`, 700KB guard; RN `Image` renders data URIs natively). No Firebase Storage needed (new buckets require Blaze). Old storage URLs fall back to initials.
- **Deleted `src/lib/supabase.ts`.** No `supabase` references remain in `app/`/`src/` (comments aside). `@supabase/supabase-js` left in package.json to avoid lockfile churn — drop it in a future cleanup. The dead `EXPO_PUBLIC_SUPABASE_*` lines in the local `.env` are inert and can be deleted.
- **`firestore.rules` extended** to the subcollections (owner-only, default-deny otherwise). **NOT YET DEPLOYED — this is the one blocking step:** Arham runs `npx firebase-tools deploy --only firestore:rules` from the repo (Claude's deploy attempt was permission-blocked). Until then every new read/write fails with "Missing or insufficient permissions" (Arham already saw this mid-migration while hot-reloading).
- **Data note:** the old Supabase data died with the project; Firestore starts empty. Nothing to backfill.
- **Gates:** `npx tsc --noEmit` = 0 errors. (api-smoke unaffected — FastAPI food-DB lane untouched.)

**Arham to do, in order:** (1) `npx firebase-tools deploy --only firestore:rules` (from repo root, logged in as arhamhfz77@gmail.com); (2) reload the app; (3) smoke: log a meal → appears on Home; water ± on Home AND Water screen (flicker gone, decrement works); chat → send → kill app → reopen → history still there; favorite a food in Search; set an avatar; check Trends/Calendar populate as days accrue.

## 2026-07-02 (Claude, session 2) — Supabase project is GONE + accent theme fix

**CRITICAL FINDING — the Supabase project no longer exists.** `prpvgqjeapmxyfroojfp.supabase.co` (the only URL in `.env`, unchanged since 2026-05-19) is NXDOMAIN, verified against both the local resolver and Google DNS (8.8.8.8), while `supabase.co` itself resolves fine. Free-tier Supabase projects get paused on inactivity and eventually removed — that lines up with a May-19 setup and sporadic use. Consequences:

- **Every Supabase-backed feature is currently broken at the network level:** food-log save + history (Home/Calendar/Trends/Achievements), water logging, chat-session persistence, favorites, weight logs, avatar upload. Auth/profiles (Firebase) and Ustad replies + scanning (Gemini/FastAPI) still work — exactly the split Arham observed on device.
- **The water-logging bug is closed as "root cause found":** the flicker-and-revert came from Home's optimistic hydration update rolling back / silently no-op'ing against a failing backend (an earlier session's uncommitted 0-row RLS guard in `water.tsx` — swept into `cfb46c6` — suspected the same class of problem while the project was still half-alive). No client fix can help now; the data plane itself is gone.
- **Decision needed from Arham (asked in chat):** (a) create a fresh Supabase project (fast restore, ~30 min: he creates it, Claude generates the schema SQL from `src/types/database.ts`, swap `.env`) — but keeps the two-database split, the anon-key authorization hole, and the free-tier pause risk right before a demo; or (b) do CDX-001 now — migrate the data plane to Firestore (bigger, ~10 screens/libs, but the logged end-state, kills the Supabase dependency + the top security finding, matches the FYP doc's Firebase story).

**Shipped this session — accent theme now actually applies (Arham-reported bug):**
- `ThemeContext` exposes `accentDeep` (green keeps the designed `#006D3D`; gold `#8A6D00`, coral `#C6403F` — same hue, darkened for contrast on white).
- Tab bar active icon/label (`(tabs)/_layout.tsx` was hardcoded `Colors.accentDeep`), Home quick-log tiles + "Ustad says" accents, auth-input focus ring, and the legacy `#1BAD66` literals in Search (fat macro, "adjustments applied" chip) + Create-meal (fat macro) all follow the selected accent now. Left alone on purpose: boot spinner (renders before preferences load) and Discover's open/closed green (semantic status, not accent).
- `npx tsc --noEmit` = 0 errors.

## 2026-07-02 (Claude) — Full audit + not-food edge case + bug batch

Arham asked for a full audit of everything prior Claude sessions built, "not food" handling for the scanner, and fixes for real bugs. Three audit passes ran (auth stack, scan pipeline, all remaining tabs); findings below are what shipped vs. what's handed off. Gates: tsc 0 errors, api-smoke 10/10. Not yet device-smoked.

- **"Not food" scan state (the feature):** backend Gemini already returns `Unknown` for non-food, but the client misread that as "backend down", burned a second on-device Gemini call, then showed a generic error. Now: `api.ts` `ApiError` carries `code:'not-food'`; scan skips the fallback and shows a first-class "That's not food" state on the preview (ForkKnife + ink title + explainer, actions become **Choose photo / Retake photo** since re-analyzing the same image is pointless). The Gemini-fallback `Unknown` path lands in the same state. **YOLO had NO abstain** (a 217-class classifier always names a dish) — live calibration: sky → "Misti Doi" @ 0.199, noise @ 0.091, wall @ 0.015 vs haleem @ 0.570 → client-side floor 0.25 in `api.ts` (`ponytail:` marked; server-side abstain queued for Codex in TO_CODEX.md).
- **Profile-wipe (CRITICAL, fixed):** Home "Unlock Premium" → paywall → pushed `/onboarding/name` → chain ended in `completeOnboarding()` writing blank `OnboardingContext` (all nulls) over the real Firestore profile (`merge:true` still writes explicit nulls). Two guards: paywall short-circuits for onboarded users (saves `is_premium`, `router.back()`); `AuthContext.updateProfile` strips null/undefined before `setDoc`.
- **UTC day-boundary (fixed, 8 files):** `dateKey()` was `toISOString()` = UTC day, 5h off PKT — late-night meals bucketed into the wrong day and Home's header date disagreed with its totals near midnight. `dateKey` is now local (date-only strings pass through), new `todayKey()`/`dayBounds()` in `analytics.ts`; all 7 screen query sites + `notifications.ts` now use real instant bounds (`.gte start` / `.lt end` — also fixes the missing 23:59:59→midnight second).
- **Chat:** Ustad reply now renders BEFORE the Supabase persist and the typing indicator resets in a `finally` (a failed save used to eat the reply and spin forever — persist errors were also silently ignored, now warned). iOS keyboard events switched to `keyboardWillShow/Hide` (`Did*` made the input bar jump ~220ms late; Android keeps `Did*`).
- **Home:** Ustad advice effect no longer re-fires a Gemini call on EVERY water tap (`waterCount` out of deps + cancel flag for the race); pull-to-refresh spinner uses `isRefetching` (RQ v5: `isLoading` is first-load only).
- **Settings:** weight/height now bounds-checked (blank inputs passed the NaN-only guard as 0 → garbage `daily_target_kcal` driving every ring).
- **gemini.ts:** all 4 calls go through `fetchGemini()` with AbortController timeouts (30s vision / 20s text) — a dropped connection can no longer hang "Analyzing…" forever.
- **Auth papercuts:** `signOut` clears the device-global `@pakalorie_onboarding_complete` flag (next account on the device no longer skips onboarding; Firestore flag keeps the same user from re-onboarding); `_layout.tsx` guard now also bounces signed-out users out of `(tabs)`/`onboarding`; Google sign-in's wait-for-id_token branch gets a 20s timeout instead of an infinite spinner.
- **Report-only (NOT fixed — in TO_CODEX.md queue / honesty flags):** Supabase anon-key authorization hole (CDX-001), unauthenticated backend API, self-grantable `is_premium`, `chat_sessions.expires_at` never set on insert (history may never round-trip — schema check queued), avatar `fetch(uri).blob()` 0-byte RN pitfall (verify on device first), `food_logs.image_path` stores ephemeral `file://` URIs, streaks still display-only.

**Files touched:** `src/lib/{api,gemini,analytics,notifications}.ts`, `src/contexts/AuthContext.tsx`, `src/hooks/useGoogleAuthSession.ts`, `app/_layout.tsx`, `app/onboarding/paywall.tsx`, `app/(tabs)/{scan,index,chat,trends,calendar-log,achievements,profile,water,settings}.tsx`. No `package.json` change, no backend change.

**Arham to device-smoke:** (1) scan the sky / a random object → "That's not food" card with Choose photo / Retake (try both engines via Settings); (2) real food scan unchanged (DB-grounded pill etc.); (3) as an existing user tap Home's "Unlock Premium" → pick either option → back on Home with profile intact (weight/name/target unchanged in Profile); (4) log a meal after ~10 PM → it shows on today, and Home totals match the header date; (5) airplane-mode a chat send → reply still appears (persist warns in console), typing dots stop.

## 2026-06-30 (Claude) — Login fix + Ustad truncation + chat keyboard + app-wide motion

Four mobile/UI issues reported from a real device, all fixed. `npx tsc --noEmit` = 0 errors. Not yet device-smoked.

- **Login button did nothing (critical):** the routing decision lived only in `app/index.tsx` (the `/` route). Signing in while sitting on `/(auth)/login` flipped `user` but nothing re-evaluated routing, so the screen never moved — the button looked dead. Signup had the same latent bug. Fix: one reactive auth guard in `app/_layout.tsx` `RootLayoutNav` (`useSegments` + `useEffect`) — when `user` is set and `segments[0] === '(auth)'`, `router.replace('/')` and let index decide tabs vs onboarding. Covers login, signup, and Google in one place.
- **Ustad (Gemini) replies cut off mid-sentence:** client `src/lib/gemini.ts` still hit `gemini-3-flash-preview` (a thinking model) with low `maxOutputTokens`, so reasoning tokens ate the answer — the same bug already fixed server-side on 2026-06-04. Applied the same fix client-side: `thinkingConfig: { thinkingBudget: 0 }` on all 4 calls (`chatWithUstad`, `identifyFood`, `generateMealFromDescription`, `getUstadAdvice`), bumped `chatWithUstad` 256→1024 and `getUstadAdvice` 64→256, and now join all `content.parts[].text` instead of only `parts[0]`.
- **Chat input hidden behind keyboard:** the input is `position:absolute` (to clear the floating tab bar), so `KeyboardAvoidingView` couldn't move it and Android had `behavior:undefined`. Replaced KAV with manual `Keyboard.addListener('keyboardDidShow/Hide')` driving a reanimated shared value for the input's `bottom` (100 closed / keyboardHeight+12 open), `withTiming` both ways, scrollToEnd on show. Works identically on iOS + Android.
- **App felt bland — refined motion added (reused existing `FadeInView`/`AnimatedPressable`, no new deps):** staggered section entrances on Home (`index.tsx`), Profile, and chat; `AnimatedPressable` press feedback on Home quick-log tiles and Profile's Trends/Calendar cards; chat message bubbles now animate in (`FadeInUp`) and suggestion chips stagger; Search food rows get `entering` + `LinearTransition` (animate in / reflow on filter); active tab-bar icon springs a gentle scale (`_layout.tsx` `AnimatedTabIcon`). Light-mode only, colors via `useTheme()`, no legacy font/icon migration (legacy chat/search/profile screens left on `@expo/vector-icons` per the piecemeal-migration guardrail). Skipped (lower value): Home pagination-dot / hydration-bar reanimated interpolation, Search section-level staggers.

**Files touched:** `app/_layout.tsx`, `src/lib/gemini.ts`, `app/(tabs)/chat.tsx`, `app/(tabs)/_layout.tsx`, `app/(tabs)/index.tsx`, `app/(tabs)/profile.tsx`, `app/(tabs)/search.tsx`. No `package.json` change.

**Arham to device-smoke:** (1) forgot-password → change → **login now lands on tabs** (no dead tap); (2) Ustad replies are full multi-sentence, not cut off; (3) tap the chat input → field rides above the keyboard, returns above the tab bar on dismiss; (4) tab through Home/Chat/Search/Profile → sections fade in, taps spring, active tab icon pops.

## 2026-06-29 (Claude) — CDX-009 DONE + DEPLOYED LIVE: server-side YOLOv8 recognition engine + in-app Gemini/YOLO switch

(Previous next-action: Arham — on-device Expo Go smoke of the Settings YOLO toggle. Still open.)

## 2026-06-29 (Claude) — CDX-009 DONE + DEPLOYED: YOLO recognition engine + in-app switch

- **Backend (live on the VPS):** `POST /recognize` gained an optional `engine` field — `gemini` (default) | `yolo`. The `yolo` path runs our trained `best.onnx` (217 classes) server-side via `onnxruntime` in `app/services/yolo_recognition.py` (mirrors the MiDaS pattern in `depth.py`), returning the **identical `RecognitionResponse` shape** so the client never branches on engine. `app/services/recognition.py` dispatches by engine; the route validates `engine` via a `Literal` (422 on bad values).
  - **Real bug caught in review/testing:** `best.onnx` already includes a softmax op in the graph (output sums to 1, non-negative). The first cut re-softmaxed it, flattening the distribution to near-uniform (max prob 0.008 ≈ 1/217). Fixed: use the output as probabilities directly, with a guard that only re-softmaxes a future raw-logits re-export. After the fix: Haleem @ 0.57 with sensible alternatives (Dal Tadka, Biryani).
  - **Class list:** `ml/artifacts/checkpoints/class_names.json` (217, index-ordered) extracted from `best.onnx` metadata via `ml/scripts/extract_class_names.py` — that's the source ultralytics writes at export, guaranteed aligned with `output0`, so no torch/ultralytics install was needed. Cross-checked count vs `ml/reports/per_class_recall.csv`.
- **App:** Settings "Recognition Engine" selector (`app/(tabs)/settings.tsx`) — two tappable option rows (Gemini / YOLOv8) styled like the accent-color picker; the selected one gets an accent border + check-circle. (A first cut used an RN `<Switch>` but `flex:1` on the label squeezed it to zero width/untappable; commit `657565e` replaced it with the option-row pattern.) Persisted via `src/lib/preferences.ts` (`getRecognitionEngine`/`setRecognitionEngine`, default `gemini`). Threaded through `src/lib/api.ts` (`recognizeFood`/`recognizeAndGroundFood` take `engine`, sent as a multipart field) into `app/(tabs)/scan.tsx`; the results card shows which engine produced the label. Gemini stays default; the client-side Gemini fallback is unchanged.
- **Deployed:** VPS pulled to `main` @ `3274416`, rebuilt, and restarted. `best.onnx` + `class_names.json` copied into the host-mounted `backend/models/yolo/` (default env paths resolve to `/app/models/yolo/...`, no `.env` change). Steps in `backend/docs/DEPLOY.md` §4c.
  - **Verified from outside the VPS:** `curl .../recognize -F image=@test_food.webp -F engine=yolo` → `Haleem` @ 0.57; `engine=gemini` (correct MIME) → `Haleem` @ 0.98 (default unchanged). `/healthz` 200, container healthy.
- **Quality gates:** backend `pytest` 21 passed / 1 skipped (incl. real-inference + 503-on-missing-model + 503-on-corrupt-model), `ruff` clean, `npx tsc --noEmit` 0 errors. Reviewed by python-reviewer (2 HIGH — uncaught exceptions on corrupt model/labels now return 503 not 500 — fixed), typescript-reviewer + code-reviewer (no CRITICAL/HIGH; cheap MEDIUM/LOW hygiene applied).
- **Not done (intentional):** on-device inference stays P2 (would break Expo Go). `engine=gemini` forwarding the client MIME to Gemini is the same pre-existing behavior (honesty flag c below) — the app sets the MIME correctly so users never hit it. `ml/artifacts/checkpoints/last.pt` and `ml/scripts/colab_train_clean.py` were left untracked (pre-existing, not part of CDX-009; `last.pt` is redundant with the committed `best.pt`).
- **Commits (on `main`, pushed):** `22e0718` backend, `e753d7c` app, `3274416` Firebase config (firestore.rules/firebase.json/.firebaserc — were deployed-live but untracked).

## 2026-06-29 (Claude, Arham-driven) — P1 FINAL CLOSED OUT; all 6 modules verified live

- **All 6 graded modules (P1 Mid + P1 Final) verified LIVE end-to-end** by pushing the real `test_food.webp` through the deployed VPS: `POST /recognize` → "Haleem" @0.98; `POST /portion` → `medium` bucket (real ONNX); `POST /calories` → grounded breakdown (`gemini_grounded`, `why`, source rows); `GET /foods/search?q=biryani` → real `desi_v1` rows. `/healthz` ok.
- **YOLOv8 training RUN COMPLETE** (free Colab T4, 50 epochs, 224px): **top-1 0.5848 / top-5 0.8659 on 217 classes** (one 1-image class dropped in the split). Strong on well-sampled dishes (biryani 0.93, chai/samosa 1.00); 0-recall classes all have ≤5 val images — the documented 14.58x imbalance, not a model fault. `best.pt` (3.5 MB) + `best.onnx` (6.6 MB) + confusion matrix + per-class recall + qualitative + training curves committed under `ml/artifacts/checkpoints/` and `ml/reports/`; `ml/MODELCARD.md` updated with results + honest error analysis. (Commits `749cebe`, `81b9d41`.)
- **Real bug fixed + pushed:** GitHub had stale `ml/scripts/prepare_dataset.py` + `train.py` (≈105 lines behind local). `prepare_dataset.py` crashed in Colab with `UnboundLocalError: split_samples` — a loop variable `split_samples` shadowed the `split_samples()` function. Local fixed versions pushed (commit `8772094`). The repo is now the proven pipeline.
- **Firebase Firestore rules DEPLOYED** to project `pakalorie-fyp` via `firebase-tools` (Arham logged in as `arhamhfz77@gmail.com`). Fixes onboarding's "Missing or insufficient permissions" (the camera-permission step writes `users/{uid}`). Rule: a signed-in user reads/writes only their own profile doc. **`firestore.rules`, `firebase.json`, `.firebaserc` are on disk but still UNTRACKED** — commit them next session for version control.
- **Expo Go confirmed working on device:** app bundles clean (full Android export, 0 Metro errors) and runs; the Firebase-in-Expo-Go path holds (the `firebaseAuth.ts` deep-import workaround bundles fine). Login correctly persists across launches (session restore working) → authed users skip `(auth)` and route to `/onboarding/goal` if onboarding incomplete (by design, not a bug).
- **Docs:** `docs/SDS.md` §2.3 → "trained baseline complete" (with metrics), §2.4 MiDaS → "LIVE" (verified on the deployed VPS, was stale "deploy pending"). Added `docs/VIDEO_SCRIPT.md` (full showcase screencast script, defense-safe recognition framing).
- **Honesty flags still open:** (a) **streaks are display-only** — `streak_count` is rendered but never computed anywhere; don't demo it. (b) **Google sign-in on Android** is unconfigured (`googleSignInAndroidClientId` empty) — email/password is the working path. (c) `/recognize` forwards the client MIME to Gemini; the app sets it correctly so users never hit it (optional 1-line default-to-jpeg hardening).

**MOBILE POLISH 2026-06-11 (Claude):** Phase 1 audit found 3 critical demo-flow bugs + 12 tsc errors; all fixed (PRs #8-#12): light theme now the fresh-install default (was dark), onboarding completion persists to Firestore + root router honors it (sign-in on a fresh device no longer forces the paywall flow), the superseded `app/onboarding/auth.tsx` is deleted (paywall now routes to /onboarding/name), notification permission prompt deferred until signed-in + onboarded, `npx tsc --noEmit` = **0 errors** (was 12), a11y labels on all demo-path icon buttons, dark-mode toggle hidden. Then the **Stitch UI reskin** (PRs #13-#18, design source committed at `stitch_pakalorie_fyp/`): sage/white/ink palette + serif headings via token swap (structure frozen, all screens inherit), PillButton system (ink primary / green save / hairline secondary), Phosphor tab bar, auth + home dashboard restyled to the mockups, scan result surfaces cosmetically aligned (also fixed scan's inverted surface-token usage). docs/DESIGN.md rewritten to match shipped tokens. Every batch gated on tsc 0 + iOS export + api-smoke 10/10.

**LIVE DEPLOY 2026-06-10 (Claude, Arham-authorized):** VPS now runs `main` @ 9d30fd7. `/opt/pakalorie-fyp` converted to a real git checkout using a **repo-scoped read-only GitHub deploy key** generated on the box (`/root/.ssh/pakalorie_deploy`, registered as "vps-deploy-readonly") — future deploys are `git pull` + compose build/up, no account tokens involved. MiDaS model downloaded on-box (sha256 matches local). **Verified from outside:** `/healthz` 200; `POST /portion` with the real Haleem photo -> `medium` bucket (identical to local); `POST /calories` with `portion_multiplier:1.3` -> 409.5 kcal (315 x 1.3 exact, `gemini_grounded`, source rows unscaled); n8n 200; Postgres external probe still False. Container healthy at 1g mem limit.

---

## Repo state

- Forked from `C:\Users\Arham\OneDrive\Desktop\AI Work\Pakalorie_v2\app` on 2026-05-07.
- Pushed to https://github.com/arhamhi/Pakalorie_FYP (private).
- Branch: `main`, tracking `origin/main`.
- Firebase Console fully set up (project created, providers enabled, Android + iOS apps registered, Firestore in Standard edition / region `asia-south1`).
- `google-services.json` and `GoogleService-Info.plist` are present at repo root (gitignored) but are reference files only now; the Expo Go path reads Firebase config from `.env`.
- `app.json` keeps Google Web/iOS client IDs for the AuthSession path. Native Firebase/Google config plugins were removed.

## What works

- **NEW (2026-06-10 Claude) — CDX-007 MiDaS depth module DONE (code+tests merged to main; VPS redeploy pending):**
  - `backend/app/services/depth.py`: MiDaS v2.1 small ONNX (official isl-org release, CPU via onnxruntime) -> relative depth -> documented heuristic (mound prominence + near-band fill) -> `small/medium/large` bucket with multipliers 0.75/1.0/1.3. `POST /portion` endpoint (multipart, standard envelope, threadpool). Missing model -> clear 503 pointing at `python -m scripts.download_midas`.
  - `/calories` gained optional `portion_multiplier` (additive, backward-compatible): scales the grounded result deterministically AFTER Gemini grounding; response carries `applied_portion_multiplier`; `source_rows` stay unscaled.
  - **Verified locally:** 16 pytest green incl. real ONNX inference; ruff clean; real Haleem photo (`test_food.webp`) -> `medium` bucket, prominence 0.24, sane stats. Methodology + honest limitations: `backend/docs/DEPTH_NOTES.md`. Deploy step documented in `DEPLOY.md` §4b (model download into a host-mounted `models/` volume; api mem bumped 768m->1g).
- **NEW (2026-06-10 Claude) — Calorie engine eval VERIFIED on the live API:** `node scripts/calorie-eval.mjs` -> **12/12 exact, MAE 0.0 kcal** across multi-portion dishes, additive + negative modifiers, and fuzzy queries, all on the real `gemini_grounded` path. Table: `backend/docs/CALORIE_EVAL.md`. This closes Phase 2 success criterion 4.
- **NEW (2026-06-10 Claude) — CDX-006 Colab notebook hardened for any group member:** `ml/notebooks/train_yolov8_cls.ipynb` is now fully self-contained (GPU assert, Kaggle token upload, private-repo clone via PAT, Drive checkpointing + dedicated resume cell, full 218-class `yolov8n-cls` baseline per the logged decision, eval + confusion matrix + per-class worst-15 error analysis, qualitative predictions on own photos, auto-generated MODELCARD block). Walkthrough: `docs/TEAM_GUIDE.md` §2. JSON validated. **The actual T4 run is the remaining step.**
- **NEW (2026-06-10 Claude) — Docs for the 50% submission:** `docs/TEAM_GUIDE.md` (Colab walkthrough, run app+backend locally, report material map, demo-day runbook with failure playbook) and `docs/SDS.md` (architecture diagram, module breakdown, RAG methodology, results incl. the live eval, security posture, honest gaps list).
- **NEW (2026-06-10 Claude) — Git housekeeping:** PR #2 (Codex deploy/ML-prep), PR #3 (Phase 5 wiring + metro fix), and PR #4 (MiDaS + notebook + guides) merged; `main` is current and the working tree is clean.
- **NEW (2026-06-04 Claude) — Phase 5 mobile wiring to the live backend (code-complete, device test pending):**
  - Added `src/lib/api.ts`: a typed client for the live API base URL `https://api.srv987636.hstgr.cloud` (reads `EXPO_PUBLIC_API_BASE_URL`, falls back to that same URL). Includes request timeout + `AbortController` (20s default, 30s for recognition), envelope unwrapping (`{success,data,error}`), an `ApiError` type, and a wrapper per documented endpoint: `checkHealth()`, `recognizeFood()`, `searchFoods()`, `getFood()`, `getAdjustedNutrition()`, `groundCalories()`, plus the orchestrator `recognizeAndGroundFood()` (image -> `POST /recognize` -> `POST /calories`, mapped into the screen's `FoodIdentificationResult` shape + `grounded` provenance). **No Gemini key is sent from the client** — recognition is server-side.
  - `app/(tabs)/scan.tsx` `runAnalysis()` now tries the real pipeline first and **automatically falls back to the existing client-side Gemini path** (`src/lib/gemini.ts` `identifyFood`) on any backend failure/timeout/"Unknown". The Gemini fallback is unchanged and still present (guardrail).
  - Results UI shows the real pipeline output without a redesign: a `DB-grounded` vs `AI estimate` source pill under the dish name, and a "How we got this" card (backend path only) surfacing the matched DB row + portion, the engine's `why`, the data source (`desi_v1` -> "Pakistani food database" / `usda` -> "USDA reference"), and `model_used`. Null fiber still renders as "—" (tolerated). Alternatives now tolerate the recognize shape (confidence `% match` when calorie estimate is absent).
  - `.env.example` `EXPO_PUBLIC_API_BASE_URL` corrected from the stale Render placeholder to the live VPS URL.
  - **Verified locally:** `node scripts/api-smoke.mjs` (new) = **10/10 PASS** against the live API (health, search, detail + null fiber, nutrition modifier math 255+60=315, grounded `/calories` with `why`/`model_used`/`source_rows`). `npx tsc --noEmit` shows **no errors in `api.ts`, `gemini.ts`, or `scan.tsx`** (the 4 remaining tsc errors are pre-existing v2 drift in `notifications.tsx`/`notifications.ts`/`FadeInView.tsx`/`ThemeContext.tsx`, untouched by this work). `POST /recognize` (multipart image) is the only path not exercisable headless — it needs the on-device test below.

- **NEW (2026-06-04 Codex) — Expo/Metro bundling unblocked on Windows/OneDrive:**
  - `metro.config.js` now excludes non-mobile project folders from Metro's file crawl: `backend`, `ml`, `dist`, `.expo`, `.tmp`, `.pytest_cache`, `.ruff_cache`, `.mypy_cache`, `.uv-cache`.
  - This fixes the local `backend\.pytest_cache` EPERM crawl warning and the likely source of the `jest-worker ... signal=SIGTERM` iOS bundling failure.
  - **Verified locally:** `npx expo export --platform ios --clear` completed successfully: `iOS Bundled ... (5017 modules)` and exported to `dist`. No Pakalorie Expo/Metro Node workers were left running after verification.
  - If Windows still kills workers while using Expo Go, start with fewer Metro workers: `npx expo start -c --max-workers 2`.

- **VERIFIED (2026-06-03 Claude) — backend is now proven against a real Postgres, not just mocks:**
  - A dedicated **pgvector Postgres 16 container runs on the Hostinger VPS** (`pakalorie-postgres`), isolated on its own Docker network + volume, **bound to `127.0.0.1:5432` only** (not public), strong generated password, `--restart unless-stopped`. n8n + Traefik confirmed unaffected. Laptop reaches it via an SSH tunnel (`localhost:5432 → VPS`).
  - `alembic upgrade head` succeeds on the live DB (migration ↔ models proven). `pg_trgm` + `vector` extensions installed.
  - `python -m scripts.seed_foods` → **`foods=160, desi_v1=30, usda=130`**, idempotent (re-run keeps 160).
  - Every endpoint smoke-tested against real data: `/healthz`; `/foods/search?q=nihari` (Nihari ranks #1, score 1.0, Urdu alias present); `/foods/meat_01` (full detail, `source=desi_v1`, null fiber, modifiers); `/foods/meat_01/nutrition` (255+60=315 kcal, null fiber; foreign portion/modifier → 422); `/calories` (real Gemini grounded path = `gemini_grounded`, and the no-key path = `local_grounded_fallback`, both = 315 kcal grounded in source rows); `/recognize` (multipart → server-side Gemini vision → `{food_label,confidence,alternatives}`; non-food image correctly returns "Unknown"). **Real-desi-photo recognition now VERIFIED (2026-06-04):** `test_food.webp` -> `Haleem` @ 0.98 confidence with sensible look-alike alternatives (Dal Gosht, Hareesa, Khichra); `.webp` input handled. The full recognition path is proven end to end.
  - **Bug found & fixed:** `gemini-3-flash-preview` is a thinking model; thinking tokens count against `maxOutputTokens`, so the calorie/recognition JSON was truncated (`MAX_TOKENS` → unparseable → 502). Fixed in `app/services/gemini.py`: request native `application/json` output and default `thinkingBudget=0` for the JSON client.
  - **Live-DB integration suite** added (`backend/tests/test_integration.py`, marker `integration`): seed counts/provenance, search, detail + null/desi vs present/usda fiber, modifier math + 422s, grounded fallback. Auto-skips when no DB is reachable, so the fast unit run still works with no DB. `ruff` clean; `pytest` green (9 unit + 8 integration with the tunnel up).
- **NEW (2026-06-04 Codex):** CDX-005 deploy artifacts are ready for VPS execution: `backend/docker-compose.prod.yml` defines only the FastAPI `api` service, joins the existing `root_default` Traefik network and `pakalorie_net` Postgres network, publishes no host port, runs `alembic upgrade head` before production Uvicorn, sets memory/CPU/PID limits, and routes `Host(\`api.srv987636.hstgr.cloud\`)` through Traefik TLS resolver `mytlschallenge`. `backend/docs/DEPLOY.md` documents the on-box `.env`, deploy, redeploy, HTTPS checks, n8n health check, and public Postgres-closed check. `backend/.dockerignore` prevents on-box `.env` secrets from being copied into the image. `docker compose -f docker-compose.prod.yml config --quiet --no-env-resolution` passes.
- **NEW (2026-06-04 Codex):** CDX-005 is LIVE. Deployed `pakalorie-api` on the Hostinger VPS from PR branch `cdx/cdx-005-006-deploy-ml-prep`; production compose built `pakalorie-api:latest`; `pakalorie-api` is healthy, attached to `root_default` + `pakalorie_net`, and publishes no host port (`8000/tcp: None`). Public HTTPS check passes: `curl -4 -i https://api.srv987636.hstgr.cloud/healthz` -> HTTP 200 `{"status":"ok"}`. Public DB-backed smoke passes: `/foods/search?q=nihari` returns Nihari from `desi_v1`. n8n still returns HTTP 200 at `https://n8n.srv987636.hstgr.cloud`. Postgres remains private: external `Test-NetConnection 179.61.246.154 -Port 5432` -> `TcpTestSucceeded=False`; Docker inspect shows `pakalorie-postgres` still only publishes `127.0.0.1:5432`.
- **NEW (2026-06-04 Codex):** CDX-006 dataset validation is complete before training. Kaggle metadata + local download confirmed `useractivated/dataset` is the Pakistani Dishes Dataset, not an unrelated generic dataset. Local audit results: `izbaiman/food-images` = 210 raw folders, 208 normalized classes, 7,260 images, 390.1 MB image bytes, 12-75 images/class; `useractivated/dataset` = 14 folders/classes, 1,400 images, 83.1 MB image bytes, exactly 100/class; merged normalized set = 218 classes, 8,660 images, 473.2 MB image bytes, 12-175 images/class, 14.58x imbalance. Full counts live in `ml/reports/dataset_audit.md`, `ml/reports/dataset_audit.json`, and `ml/reports/class_counts.csv`. Added `ml/` scaffold: dataset prep/audit, train/eval scripts, Colab notebook, requirements, draft model card, and model artifact placeholder. Training has not been run yet.
- **NEW (2026-06-03 Codex):** `backend/` FastAPI service exists on branch `cdx/p1final-foodbackend`.
- **NEW (2026-06-03 Codex):** Local health smoke works through Uvicorn: `GET /healthz` returned `{"status":"ok"}` on `http://127.0.0.1:8000`.
- **NEW (2026-06-03 Codex):** `backend/docker-compose.yml` defines FastAPI + `pgvector/pgvector:pg16` Postgres with named volume. Docker image pull completed, but Docker Desktop failed container creation with a 502/OOM, so full `docker compose up db -d` verification is still pending.
- **NEW (2026-06-03 Codex):** Alembic baseline exists and renders offline SQL cleanly. It enables `pg_trgm` + `vector` and creates `foods`, `food_aliases`, `nutrition_facts`, `portion_sizes`, `modifier_constants`.
- **NEW (2026-06-03 Codex):** Seed files exist in-repo: `backend/data/desi_seed.json` (30 curated desi dishes) + `backend/data/usda_foundation_sample.json` (130 USDA Foundation Foods rows). Seed normalizer validates total target = 160 rows. Live DB seed run is pending Docker stability.
- **NEW (2026-06-03 Codex):** Endpoints implemented: `POST /recognize`, `GET /foods/search`, `GET /foods/{id}`, `POST /foods/{id}/nutrition`, `POST /calories`. All non-health endpoints return `{success,data,error}` envelopes.
- **NEW (2026-06-03 Codex):** `POST /calories` retrieves nutrition rows first via `pg_trgm`, then uses Gemini when `GEMINI_API_KEY` is configured, with a deterministic local grounded fallback for tests/no-key mode. pgvector is enabled in the DB for future embedding retrieval.
- **NEW (2026-06-03 Codex):** Backend handoff docs exist: `backend/docs/API_CONTRACT.md` for Claude mobile wiring and `backend/docs/LOCAL_DB_SMOKE.md` for the next DB verification attempt.
- **NEW (2026-06-03 Codex):** Backend package metadata is installable (`uv sync` builds `pakalorie-backend==0.1.0`); Dockerfile now copies source before `pip install .`.
- **NEW (2026-06-03 Codex):** OpenAPI now has typed response models for the backend endpoints. Live Uvicorn smoke verified `/healthz` and `/openapi.json` paths.
- **NEW (2026-06-03 Codex):** Root `.pre-commit-config.yaml` added for backend ruff check/format hooks.
- **NEW (2026-06-03 Codex):** Backend pytest coverage now includes 9 tests: calorie engine fallback, nutrition modifier math, health, missing Gemini key error envelope, OpenAPI route docs, and seed invariants for 30 desi + 130 USDA rows.
- All 14 v2 tab screens compile (Expo SDK 54, NativeWind, Expo Router, TanStack Query).
- Color tokens defined in `src/constants/colors.ts` â€” surface/text/accent semantic tokens, light + dark.
- 3 accents already live: green `#1BAD66`, gold `#FFC107`, coral `#FF6B6B`.
- **Day 2:** Firebase + Google Sign-In + Geist + Instrument Serif installed.
- **Day 2 / revised 2026-05-19:** `src/lib/firebase.ts` initializes the Firebase JS SDK from `EXPO_PUBLIC_FIREBASE_*` values and configures AsyncStorage-backed auth persistence through an Expo Go-safe Firebase Auth ESM wrapper.
- **Day 2 / revised 2026-05-19:** `src/contexts/AuthContext.tsx` uses Firebase JS Auth + Firestore modular APIs. API surface preserved except `signInWithGoogle` now receives an AuthSession ID token.
- **Day 2:** `src/types/profile.ts` defines Firestore-shaped Profile (re-exported from `database.ts` for backwards-compat).
- **Day 2 / revised 2026-05-19:** `src/lib/authErrors.ts` normalizes Firebase + Google AuthSession errors into project `AuthError` shape.
- **NEW (Day 3):** `src/constants/fonts.ts` exports `FontFamily` + `Type` token system (Geist + Instrument Serif).
- **NEW (Day 3):** `src/constants/spacing.ts` exports `Spacing` (8pt grid) + `Radius` tokens.
- **NEW (Day 3 / revised 2026-05-19):** `app/_layout.tsx` loads Geist + Instrument Serif (legacy fonts kept loaded so un-migrated v2 screens keep rendering). Native Google configuration was removed.
- **NEW (Day 3):** `app/index.tsx` is now a pure auth-state router â†’ `/(auth)/welcome` for unauthed users, `/onboarding/goal` for authed-but-not-onboarded users, `/(tabs)` otherwise.
- **NEW (Day 3):** `app/(auth)/{_layout,welcome,login,signup,forgot-password}.tsx` shipped with Geist + 70/20/10 token styling.
- **NEW (Day 3):** `src/components/auth/AuthFormPrimitives.tsx` â€” shared atoms (AuthHeader, AuthInput, PrimaryButton, GoogleButton, Divider, FootLink) used across the form screens.
- **NEW (Day 3):** TypeScript clean across all Day 3 files. Pre-existing v2 errors unchanged (still documented for Phase 2).
- **NEW (Day 3.5):** Phosphor adopted (`phosphor-react-native`). All new code uses `*Icon` exports; `@expo/vector-icons` banned in new code.
- **NEW (Day 4-5):** `app/(tabs)/scan.tsx` rewritten against DESIGN.md Â§5 â€” Phosphor icons, Geist + Instrument Serif typography, 70/20/10 tokens. Hero numeric (Instrument Serif), 4-card macro grid (now includes Fiber), confidence pill, alternatives card when confidence <70%, medical disclaimer footer, "Save to history" sticky CTA, denied-permission card with "Open settings" fallback. Servings stepper / modifiers / meal type / notes preserved from v2 but restyled. Type-check clean for the rewritten file.
- **NEW (2026-05-19):** `src/hooks/useGoogleAuthSession.ts` wires Google OAuth through `expo-auth-session`. It deliberately returns a clear Expo Go error because OAuth needs a development/production build with the app's custom scheme.
- **FIX (2026-05-19):** `src/lib/firebaseAuth.ts` bypasses Metro's React Native Firebase Auth bundle and imports Firebase Auth's browser ESM bundle directly. This keeps Auth on the same Firebase app/component registry as `firebase/app` and addresses the Expo Go runtime crash: `Component auth has not been registered yet`.

## What's broken / stubbed

- Scan/auth flows haven't been smoke-tested end-to-end on device yet â€” Arham to run `npx expo start -c --max-workers 2`, scan with Expo Go, and exercise: welcome â†’ signup/login with email â†’ scan â†’ result â†’ save â†’ history.
- Google OAuth is code-wired but not an Expo Go acceptance item. Test it in a dev/production build only if it must appear in the P1 Mid live demo.
- Save-to-history STILL writes to Supabase `food_logs`, not Firestore. The v2 read paths in `app/(tabs)/index.tsx` and `app/(tabs)/calendar-log.tsx` still read from Supabase, so flipping save in isolation breaks history. Migration paired with CDX-001 (Codex's Firestore migration spec).
- AuthContext methods `signInWithApple`, `signInWithPhone`, `verifyOtp` throw `not-implemented` â€” deferred to P1 Final / P2.
- Pre-existing v2 type errors in `chat.tsx`, `notifications.tsx`, `search.tsx`, `index.tsx`, `settings.tsx` â€” not from auth/scan migration; will fix when those screens are touched.
- v2's existing `app/onboarding/auth.tsx` is now superseded by the new `(auth)` group but still on disk; only reachable from the onboarding flow. Decision pending: rip it out or wire onboarding to redirect to `(auth)/login`.
- v2 legacy screens still reference `@expo/vector-icons` + PlusJakartaSans/IBMPlexMono. New code is on Phosphor + Geist; sweep happens piecemeal as those screens get touched.
- `android/` folder is still committed from the earlier native prebuild. It is stale for the Expo Go path; do not treat it as source of truth unless a future session intentionally regenerates it.
- ~~Docker Desktop is currently unstable on this machine for DB integration...~~ **RESOLVED (2026-06-03 Claude):** stopped fighting local Docker Desktop. The DB now runs on the always-on **VPS** (pgvector container, 127.0.0.1-only) and is reached from the laptop over an SSH tunnel. Migration + seed + full endpoint smoke + integration tests all pass against it. Local Docker is no longer on the critical path.
- ~~`/recognize` real-dish accuracy is unproven...~~ **RESOLVED (2026-06-04):** verified on a real photo (`test_food.webp` -> `Haleem` @ 0.98, plus sensible alternatives; `.webp` handled). Recognition is proven end to end.

## Current target: P1 Final (7th-sem FINAL, cumulative 50%, due before July 2026)

FYP = 12 modules / 4 milestones / 25% each. **P1 Mid (Auth + Capture/Results UI + YOLOv8-as-Gemini-stub) was SUBMITTED at midterm = 25%.** Current target = **P1 Final** (next 25%, cumulative 50%).

**P1 Final â€” 3 graded modules + 1 carryover (all active):**
1. **Food Database API** â€” FastAPI + PostgreSQL + seed (â‰¥150 desi dishes). Foundational. (Codex CDX-002..005.)
2. **Calorie Calculation Engine + RAG** â€” retrieve nutrition from the food DB, Gemini generates a grounded calorie/macro breakdown. Showpiece. (Codex CDX-008.)
3. **Volume & Depth Estimation â€” MiDaS** â€” minimal effort, accept partial marks. (Codex CDX-007.)
4. **(carryover) YOLOv8 real training** â€” replaces the Gemini recognition stub; classification model on Kaggle desi-food data. (Codex CDX-006.)

**Already done (P1 Mid, submitted at midterm):** Authentication âœ…, Capture/Results UI âœ…. Both on the Expo Go / Firebase JS SDK path (end-to-end device smoke-test still pending â€” see below).

**Claude's P1 Final work:** wire the mobile app to the new FastAPI endpoints (`src/lib/api.ts`), update the results screen to show the real pipeline output (recognition â†’ portion â†’ grounded calorie breakdown), demo + docs. Most of P1 Final is Codex's backend/ML lane.

**Later (P2, 8th sem):** Model Optimization & Quantization, Data Viz + Calorie Compensation, Real-Time Inference Pipeline, Urdu Localization, Health Data Sync, AI Chat Coach.

Full mapping + rationale: `DECISIONS.md` (2026-06-03).

## What's next (immediate)

1. **Arham — VPS redeploy (takes `/portion` live):** on the VPS, `git pull` + `DEPLOY.md` §4b (one-time MiDaS model download) + `docker compose -f docker-compose.prod.yml up -d --build`, then `curl -X POST .../portion -F "image=@photo.jpg"`. Or grant SSH approval and hand it to Claude/Codex.
2. **Any group member — run the Colab training** (`docs/TEAM_GUIDE.md` §2, ~90 min on a free T4) and send back the Drive artifacts; paste `modelcard_block.md` into `ml/MODELCARD.md`. This closes CDX-006/Phase 3.
3. **Arham — on-device Expo Go smoke test** (unchanged, see "What Arham needs to test on device" below) + own held-out food photos for the notebook's qualitative cell.
4. **Optional (Claude, after redeploy + device test):** wire `/portion` into the mobile scan flow (call it alongside `/recognize`, pass `multiplier` to `/calories.portion_multiplier`); record the backup demo video.
5. **Open:** Google OAuth dev-build need for the live demo vs. email/password through Expo Go (unchanged).
6. **DONE earlier:** planning re-baseline (2026-06-03); CDX-002..005 + CDX-008 live (2026-06-03/04); Phase 5 wiring code-complete (2026-06-04); CDX-007 MiDaS code+tests, calorie eval 12/12, Colab notebook hardening, TEAM_GUIDE + SDS, PRs #2-#4 merged (2026-06-10).

## What Arham needs to test on device (Phase 5 backend wiring + 2026-06-11 polish)

**NEW (post-polish additions to the checklist):**

1. Fresh launch renders **light/sage** (no dark flash); no notification permission dialog over the welcome screen.
2. Welcome → signup → onboarding: after the paywall you land on the **name** screen (no "create account again" screen).
3. Complete onboarding → kill app → relaunch lands on tabs. Then sign out and sign back in: you go **straight to tabs**, not back through onboarding (Firestore flag).
4. Stitch visuals hold up on the Android phone: sage background, white floating cards (Android uses elevation fallback, no blur shadows), serif headings, pill buttons, Phosphor tab bar, home quick-log tiles, scan result cards.
5. Notification permission prompt appears only after onboarding completes.

**Original Phase 5 checks (unchanged, still required):**

The scan flow is wired to the live backend in code and the API contract is verified (10/10 smoke via `node scripts/api-smoke.mjs`, full typecheck now at 0 errors), but the `POST /recognize` multipart image upload can only be exercised on a real device. Run `npx expo start -c --max-workers 2`, open in Expo Go, and check:

1. Camera or gallery -> take/pick a desi food photo -> the result screen appears.
2. The result shows a green "DB-grounded" pill under the dish name (the live pipeline ran). Calories/macros come from the backend, and the "How we got this" card shows the matched DB row + portion, the engine's "why", the data source ("Pakistani food database"), and the model.
3. A null-fiber dish (most desi dishes) shows a dash in the Fiber card, no crash.
4. Turn off Wi-Fi/data (or point `EXPO_PUBLIC_API_BASE_URL` at a dead host) and scan again: it should fall back to the on-device Gemini path and show an "AI estimate" pill instead, still producing a full result. The fallback needs `EXPO_PUBLIC_GEMINI_API_KEY` in `.env`.
5. "Save to history" still works (still writes to Supabase until CDX-001).

If recognition returns "Unknown" on a clear food photo, note the dish + photo so the prompt/model can be tuned. Report results in `TO_CLAUDE.md`.

## Plan reference

Full plan at `C:\Users\Arham\.claude\plans\and-they-actually-need-shimmering-volcano.md`.

## 2026-11-11 (Claude, P2 Mid takeover by Hussnain) — three P2 Mid modules added

Details and honest limits: `docs/P2_MID.md`. Not committed yet. Verified: `npx tsc --noEmit` clean, Metro Android bundle builds, compensation math spot-checked. NOT verified: on-device behaviour of the Budget card and Live scan, quantized-model accuracy (needs the Kaggle datasets).

- Quantization: `ml/scripts/quantize.py` + `ml/reports/quantization.md` (dynamic INT8 1.79 MB vs 6.89 MB).
- Compensation: `src/lib/compensation.ts` (only place the adjusted target is computed), `src/components/home/BudgetCard.tsx`, Firestore `activity_logs` via `src/lib/db.ts`, wired in `app/(tabs)/index.tsx`.
- Live scan: `src/hooks/useLiveRecognition.ts` + Live toggle in `app/(tabs)/scan.tsx` (server-streamed YOLO, ~0.8 s/frame).
- Backend moved to https://pakalorie-api.theredolanse.com (Claude replaced Gemini server-side); owner Arham, no SSH.
- Next owner: Hussnain. Next: run quantize.py with the dataset for accuracy, device smoke test, record demo, write report.
- Trends: added a Macro Split card (`app/(tabs)/trends.tsx`). Typecheck + Android bundle pass; not viewed on a device. Web preview was tried and abandoned (Metro runs out of memory on web); do not add react-native-web.
- Fix (2026-11-11): `AuthContext.ensureProfileDocument` now reloads the profile after seeding it. Root cause of "Home shows 2000 kcal / no name / default macros" after sign-up: the auth listener fetched the profile before the doc existed (profile = null), and `updateProfile`'s optimistic update is a no-op on a null profile. Not re-tested on a device yet.
- Known, not fixed: Ustad chat and Create Custom Meal call Gemini from the app and need `EXPO_PUBLIC_GEMINI_API_KEY` (no backend chat endpoint exists). Back arrow overlaps the title on the photo-explainer onboarding screen.
- 2026-11-11 iOS-simulator test of the P2 Mid build (friend): sign-up fix, activity log, scan+log, Macro Split all PASS; Live scan only partly testable (no camera); carry-over untested. Follow-ups applied: Live overlay shows the top guess as "Maybe: ..." under 35% (YOLO gave 10% on a correct haleem photo); back arrow no longer overlaps content on the photo-explainer and height/weight onboarding screens (paddingTop 108; other onboarding screens use the same absolute arrow, check if they collide); carry-over comment now matches the /3 math. Details in docs/P2_MID.md.

## 2026-12-10 (Claude, with Hussnain) — Health Data Sync built (P2 Final), NOT yet tested on a phone

- Android Health Connect, read-only: steps, active calories, workouts, weight. `src/lib/health.ts`, `src/hooks/useHealthSync.ts`.
- UI: `app/(tabs)/activity.tsx`, `src/components/health/`, Home card `src/components/home/ActivityCard.tsx`.
- Budget: synced calories replace manual activity logs for the same day (`mergeBurned` in `compensation.ts`). If no active calories are recorded, they are estimated from steps and labelled as such.
- Synced weight is written to `weight_logs/health_{date}`.
- Needs a custom build: `npx eas-cli build --profile development --platform android`, install the APK, then `npx expo start --dev-client`. For Expo Go use `npx expo start --go` (health UI hides itself there).
- `.easignore` leaves out the stale committed `android/` folder so EAS regenerates it from `app.json`.
- Verified: tsc clean, Android bundle exports, manifest has the health permissions and minSdk 26, three screens viewed in web preview with sample data. NOT verified: native build, permission flow, real Health Connect reads.
- Uncommitted. Next owner: Hussnain (run the build, test on an Android phone).
- 2026-12-10: EAS development build SUCCEEDED (build d7794157, Expo account milocplusplus, project linked in app.json). Phone install and Health Connect test still pending.

## 2026-12-10 (Claude, with Hussnain) — AI Chat Coach (Ustad) finished (P2 Final), NOT yet tested on a phone

- Chat screen redesigned (`app/(tabs)/chat.tsx`, pieces in `src/components/chat/ChatParts.tsx`): Geist/Instrument Serif, Phosphor icons, glowing cards like the Activity screen, a "today" strip (kcal left, protein, water, steps), animated typing dots, follow-up suggestion chips after each reply, time labels.
- Ustad now sees the user's real day: `src/hooks/useCoachContext.ts` computes kcal left with the same `computeCompensation` inputs and query keys as Home (so the numbers match and refresh when a meal is logged), plus today's meal names, steps, burned kcal and workouts (Health Connect, else manual activity logs).
- Errors: `chatWithUstad` (`src/lib/ai.ts`) now throws; the screen shows "Couldn't reach Ustad. Retry" and the error is never saved into the history.
- Past chats: `app/(tabs)/chat-history.tsx` (hidden tab) lists unexpired, non-empty sessions (`listChatSessions`/`getChatSession` in `src/lib/db.ts`); tapping one reopens it in the chat via `?session=`. Messages now store an `at` timestamp (older ones lack it).
- Backend (`backend/app/schemas/ai.py`, `backend/app/services/coach.py`): new optional context fields (meals, steps, burned, workouts, target) and prompt rules (answer from context, never invent, cannot log food, stay on topic). Tests 27 passed / 3 skipped. **NOT deployed** — Arham must redeploy (TO_CODEX.md). Until then the app also sends the same facts as a hidden `[Today: ...]` line in front of each message (`todayNote`), so it works on the live server today.
- Evaluation: `node scripts/coach-eval.mjs` → `backend/docs/COACH_EVAL.md`: 14/15 on the live server, avg ~3 s. The failure is off-topic (it wrote Python code); the new prompt rule fixes it after the redeploy.
- Verified: `npx tsc --noEmit` clean; backend tests pass; screens viewed in a web build with sample data (temporary preview route, deleted). NOT verified: the real chat against Firestore on a phone (send, retry with Wi-Fi off, new chat, Past chats reopen), keyboard behaviour, Health Connect steps in the strip.
- Not done: Home still computes the same budget inline (same functions as `useCoachContext`, could share the hook later). Uncommitted. Next owner: Hussnain (phone test), Arham (backend redeploy, then re-run the eval).
