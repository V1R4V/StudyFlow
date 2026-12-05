# StudyFlow

**A one-stop workspace to plan your week, focus on your work, and see your progress.**

StudyFlow brings subjects, weekly goals, scheduling, a study timer, session history, and analytics into one connected app. Use it for coursework, DSA, interview preparation, personal projects, or any work you want to make time for.

[Open StudyFlow](https://studyflow.vibhrav.com/)

![StudyFlow dashboard with a study timer, weekly trend, daily schedule, and goal progress](assets/screenshots/dashboard.png)

*All screenshots use my study data captured from the app. Users have to populate and build data with time and tracking*

## The idea behind StudyFlow

When you are balancing classes, interview preparation, and projects, it helps to see both your intentions and your actual effort. StudyFlow started with a simple idea: a screen-time-style dashboard for studying, where you can see where your focused time goes and how it adds up.

The app connects a practical loop: **plan → focus → save → review → adjust**. Set a goal, make room for it during the week, and study. Each saved session feeds your history, weekly progress, and statistics, so you can decide what deserves your attention next.

The aim is to make everyday tracking easy enough to keep using, with the detail needed to answer useful questions: How much did I study? Which subject needs more time? Am I meeting my goals? When do I tend to focus best?

## One connected workflow

| Page | What it helps you do |
| --- | --- |
| **Dashboard** | Start a timer, review daily focus and streaks, switch the weekly trend between minutes and hours, and see your schedule and subject progress. |
| **Command Center** | Set weekly goals and plan time from Sunday through Saturday. See logged study beneath each day and colored goal progress beside each subject. |
| **Subjects** | Create and manage subject names and colors, with links to their sessions and planning. |
| **Sessions** | Review recorded work, filter by subject or date, group sessions by day, week, or month, edit entries, and import or export CSV. |
| **Statistics** | Explore time distribution, subject breakdowns, focus ratings, consistency, streaks, activity patterns, and the study calendar heatmap. |

The timer supports **Pomodoro, custom countdown, stopwatch, and break modes**. When you finish a study session, review its duration and save it with a focus rating, notes, and distraction count. Breaks are recorded separately from study time.

## The thinking behind the design

- **Progress follows saved study.** A one-hour DSA session moves a two-hour DSA goal to 50%, even if you never scheduled it. Entering planned hours sets your intention; studying earns the progress.
- **Each subject has its own target.** Extra time on one subject stays in your total study time. It does not finish an untouched goal for another subject. Reached goals get an automatic checkmark.
- **Each page has a clear job.** Subject details live in Subjects, goals and scheduling live in Command Center, and the dashboard brings your activity together. The planner keeps progress beside the plan so you can adjust it in context.
- **Weeks and time should be understandable.** Weekly dashboard progress, planning, and session comparisons use Sunday–Saturday. Recorded seconds are preserved, and the dashboard lets you explore earlier days and weeks.
- **Color and reflection connect the experience.** Subject colors carry through the planner, history, and charts. Notes and focus ratings add context to the hours, helping you recognize patterns and make a better plan for the next week.

## Take a look

<details>
<summary>📅 Command Center — weekly planning and subject goals</summary>

![Weekly Planner with Sunday–Saturday scheduling, logged study, subject-colored progress bars, and a completed goal](assets/screenshots/weekly-planner.png)

Plan daily hours, edit weekly targets, and follow actual study progress in the same table. You can also import last week's plan into empty slots.

</details>

<details>
<summary>📝 Sessions — a record of the work you did</summary>

![Session history filtered to the current week, with durations, focus ratings, notes, and edit actions](assets/screenshots/sessions.png)

Filter and group your sessions, correct an entry, and keep your work portable with CSV import and export.

</details>

<details>
<summary>📊 Statistics — understand your patterns over time</summary>

![Statistics with study totals, consistency, focus ratings, a time-distribution chart, and subject breakdown](assets/screenshots/statistics.png)

Explore a day, a preset time range, or a custom window. See how your time is distributed and use activity views and the heatmap to explore when you study.

</details>

## Desk art

StudyFlow looks like a physical study desk: porcelain and graphite surfaces, one desk-orange accent, controls that behave like real objects (a detent range dial, a metal switch, sculpted keycaps). The art that ships with the app:

| What | Where | Notes |
|---|---|---|
| Logo | `src/components/BrandMark.jsx`, `public/favicon.svg`, `public/favicon-dark.svg` | Porcelain tile holding an orange dial; at night a graphite tile with an ivory dial. Used in the sidebar, sign-in, invite and landing pages (the landing, sign-in and invite pages use their own dark "ember" look from `src/styles/landing.css`). The browser tab icon switches with the theme too. |
| Subject marks | `public/desk/mark-*-{light,dark}.webp` | 48 rendered desk objects, 192px, a light and a dark version each, grouped in the picker as study and work, computing, maths and science, and humanities and arts. |
| Engraved glyphs | `src/components/SubjectIconTile.jsx` | 32 Phosphor duotone icons grouped by field of study (computing, maths and data, sciences, humanities and languages, arts and media, career and life). |
| Empty states | `public/desk/empty-*.webp` | Timer (no sessions), index cards (no reminders), keycap (404). Light mode only. |

Every subject gets an icon tile tinted with its own colour, in light and dark. Pick one in Subjects (edit or add); **Auto** chooses a mark from the subject's name, so "CS564" gets the database, "MATH340" the calculator and "CS640 Networks" the router. The choice is saved as the subject's `icon` field. The **Hue** switch beside the preview turns the tint off for a plain porcelain (or graphite) tile; that's saved as `iconTint: false`, and the subject keeps its colour everywhere else.

The source art (Gemini sheets, concepts, screenshots) lives outside the repo in `~/Code/Frontend_Assets_From_Vibhrav/StudyFlow/`.

## Start your own flow

1. Add the subjects or activities you want to track.
2. Set weekly goals and schedule time in Command Center.
3. Choose a subject on the dashboard and start a timer.
4. Save your session, then review your progress and adjust the next day's plan.

Members sign in with Google or email and password to save your subjects, sessions, and plans in Firebase and access them across devices. The app supports light and dark themes and responsive layouts.

## Invite-only access

StudyFlow is invite-only. The landing page's buttons lead to `/invite`, and the app itself (`/app`) is
for signed-in members only; guest mode is closed. Firebase Auth can't refuse a new Google or email
sign-up without paid blocking functions, so an account that signs in without access is signed straight
back out (after redeeming a code it brought, if it brought one) and lands on `/invite` with the reason.
Whatever the app shows, an account reaches no cloud data until it joins with an invite code: the
Firestore rules enforce this, so it holds for direct API calls too. Data a past guest left in their
browser stays there and moves into their account when they join.

- **Codes:** 20 letters and numbers (100 random bits), made in the browser and stored only as their
  SHA-256. Each code has a number of uses (1 to 25) and an optional expiry. Every use claims its own
  slot document, so two people can't share the last use.
- **Joining:** the person enters their code on `/invite` (a link like `/invite?code=...` fills it in),
  then signs in or creates an account; the code is redeemed the moment they're signed in.
- **Admin:** the admin sees an **Invites** card in Settings: make a code (shown once), turn codes off,
  and remove people. Removing someone cuts them off at once; their data is kept.
- **Existing accounts keep working:** the setup script makes every account that exists today a member.

### Switching it on (in this order)

1. Make every existing account a member and yourself the admin. With the Google account that owns the
   Firebase project signed in to gcloud:

   ```bash
   node scripts/invites.mjs setup --project <firebase-project-id> --account <your-google-account> --admin-email <the-email-you-sign-in-to-StudyFlow-with>
   ```

   Add `--dry-run` first to see the count without writing anything.
2. Deploy the rules: `firebase deploy --only firestore:rules`
The app works with either rules version: until step 2, signed-in accounts get in as before, so the
code can go live before the rules do.

`node scripts/invites.mjs check ...` counts accounts without access, and `node scripts/invites.mjs make ...`
makes a code without opening the app.

Tests that try to get past the gate run against the emulator:

```bash
firebase emulators:exec --only firestore,auth --project demo-studyflow-invites "npm test"
```

## Agent (beta)

The **Agent** page lets you ask Claude to plan your week, set goals, log study you already did and add reminders. Claude runs on your own Mac with your own Claude login (Claude Code), so there is no API key and nothing to configure on Vercel. The page only appears for the account the Mac worker serves.

**How it works**

1. The Agent page saves your message as a job in `studyflow_v1/{uid}/agentJobs`.
2. A small worker on your Mac (`worker/`) picks it up, reads a snapshot of your subjects, plans, recent sessions and open reminders, and runs Claude Code headless.
3. Claude answers with a reply and a list of proposed changes. The worker checks every change and stores the proposal on the job.
4. The page shows each change with **Apply** and **Skip**. A change runs only when you apply it, in your browser, through the same code the rest of the app uses.

**How it is kept safe**

- The worker only reads and writes `studyflow_v1/{STUDYFLOW_OWNER_UID}`, and it writes only the job and its status. It never writes subjects, sessions, plans or reminders.
- Claude Code runs with no tools, no MCP servers, no plugins, hooks, skills or settings files, no saved session and an empty temporary folder. The prompt goes in on stdin and the answer must match a fixed schema. `ANTHROPIC_API_KEY` is never passed to it.
- Proposed changes come from a fixed list of five (create a subject, set a goal, set planned hours, log past study, add a reminder). There is nothing to delete. Each change is checked by the worker and again by the browser: known fields only, values in range, subjects must be yours, no study logged in the future, at most 12 per message.
- Every change is applied under your own Firebase session, so `firestore.rules` still decide each write, and each one is claimed in a transaction so it can't run twice.
- `firestore.rules` let only you read or queue your jobs, and only once your worker has checked in (the app can't create that status itself). The app can't write Claude's answer, re-open a finished job or delete jobs.

**Set it up on your Mac**

1. Install Node.js 22+, Claude Code and the Google Cloud CLI. Run `claude update`, then `claude` once and sign in with your Claude account. Run `gcloud auth login` with a personal Google account that can open the Firebase project. Avoid a school or work account: those often make Google ask for the password again, and a background worker can't type it, so it stops checking in.
2. Clone this repo on the Mac, then install the worker's packages:

   ```bash
   cd StudyFlow/worker
   npm install
   ```

3. Deploy the Firestore rules from this branch: `firebase deploy --only firestore:rules`.
4. Try the worker in a terminal. The uid is the one for the account you sign in to StudyFlow with (Firebase console > Authentication > Users); `STUDYFLOW_GOOGLE_ACCOUNT` is the account you used for `gcloud auth login`. They can differ.

   ```bash
   STUDYFLOW_OWNER_UID=your-firebase-uid \
   STUDYFLOW_GOOGLE_ACCOUNT=you@example.com \
   STUDYFLOW_PROJECT_ID=your-firebase-project-id \
   node index.mjs
   ```

   The Agent item appears in the sidebar within a minute. Stop it with Ctrl+C.
5. Keep it running in the background: copy `worker/com.studyflow.agent-worker.plist` to `~/Library/LaunchAgents/`, replace every `REPLACE_` value (`which node claude gcloud` shows the folders for `PATH`), then:

   ```bash
   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.studyflow.agent-worker.plist
   ```

   Logs go to `~/Library/Logs/studyflow-agent-worker.log`. To stop it: `launchctl bootout gui/$(id -u)/com.studyflow.agent-worker`.

   The plist runs the worker under `caffeinate -i`, so the Mac doesn't idle-sleep while it runs. Closing the lid on battery still puts it to sleep.

Optional worker variables: `STUDYFLOW_CLAUDE_MODEL` (the default model alias, such as `sonnet`), `STUDYFLOW_CLAUDE_BIN` (full path to `claude`), and `STUDYFLOW_CODEX_BIN` (full path to `codex`). The model menu offers Claude and Codex models; Default uses `STUDYFLOW_CLAUDE_MODEL`. Codex requires the Codex CLI and a signed-in account (`codex login`), and runs using that account's model access and usage. The selected model receives the same study snapshot and returns changes for your review. If your Mac is asleep, messages wait, and anything older than 6 hours is turned down so it isn't planned against a stale date.

**Optional connections.** In Settings, connect Google Calendar and allow its requested access. The connection lasts for the current browser session; reconnect after a refresh or when access expires. Calendar events appear as proposed changes and are created only when applied. Explicit start and end times are required.

Canvas integration currently supports UW–Madison (`canvas.wisc.edu`) and reads upcoming assignments only. Turn it on in Settings, then create a Canvas access token in Canvas Account → Settings → Approved Integrations. On the worker Mac, run the following in zsh and paste the token when prompted. The prompt does not echo it; do not paste the token into chat. The token remains in a private local file, not in Firestore or the model prompt. Assignment titles, course names and due dates are sent to the selected model while the integration is on.

```zsh
mkdir -p ~/.config/studyflow
umask 077
read -s 'studyflow_canvas_token?Canvas access token: '
printf '%s' "$studyflow_canvas_token" > ~/.config/studyflow/canvas-token
unset studyflow_canvas_token
```

Turn Canvas off in Settings to stop including Canvas assignments. Removing the local file and revoking the token in Canvas disconnects the Mac completely. Campus policies may restrict creating tokens.

**When the page says "Mac offline".** The worker checks in every 30 seconds; after 2 minutes without a check-in the page shows offline, with the time it was last seen. That means the Mac was asleep or the worker wasn't running. On the Mac:

```bash
cd StudyFlow && git pull && cd worker && npm install && npm run doctor
```

`npm run doctor` only reads. It says whether launchd runs the worker and how it last exited, when the Mac last slept and why, whether the Google sign-in answers, which StudyFlow login the worker serves, when the worker last checked in, and how many messages wait.

To switch the Google account or the StudyFlow login the worker uses, change the values in the installed plist and reload it:

```bash
gcloud auth login you@gmail.com
PLIST=~/Library/LaunchAgents/com.studyflow.agent-worker.plist
plutil -replace EnvironmentVariables.STUDYFLOW_GOOGLE_ACCOUNT -string you@gmail.com "$PLIST"
plutil -replace EnvironmentVariables.STUDYFLOW_OWNER_UID -string your-firebase-uid "$PLIST"
launchctl bootout gui/$(id -u)/com.studyflow.agent-worker; launchctl bootstrap gui/$(id -u) "$PLIST"
cd StudyFlow/worker && npm run doctor
``` Restart the worker with `launchctl kickstart -k gui/$(id -u)/com.studyflow.agent-worker`. After a `git pull` that changes the plist, copy it again and run `launchctl bootout` then `launchctl bootstrap` as in step 5.

## Technology

- **Interface:** React, React Router, React Bootstrap, and Bootstrap.
- **Build tooling:** Vite.
- **Charts:** Custom SVG and CSS visualizations.
- **Accounts and storage:** Firebase Authentication and Cloud Firestore, with localStorage for guest data and signed-in caching.
- **Hosting:** Vercel.
- **Regression tests:** Node's built-in test runner.

## Run locally

Use **Node.js 20.19+ (20.x) or 22.12+**, and npm.

```bash
git clone https://github.com/V1R4V/StudyFlow.git
cd StudyFlow
npm ci
```

Create a `.env` file in the project root with your Firebase web app configuration:

```dotenv
VITE_FIREBASE_API_KEY=your-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-storage-bucket
VITE_FIREBASE_MESSAGING_SENDER_ID=your-messaging-sender-id
VITE_FIREBASE_APP_ID=your-app-id
```

Enable Google and/or email/password sign-in in Firebase Authentication and create a Firestore database. The repository's access rules are in [firestore.rules](firestore.rules). Analytics and App Check can be configured through the optional `VITE_FIREBASE_MEASUREMENT_ID` and `VITE_FIREBASE_APPCHECK_SITE_KEY` variables.

```bash
npm run dev
```

Open the localhost URL printed by Vite, usually `http://localhost:5173`.

To check the calculation regressions and create a production build:

```bash
npm test
npm run build
```
