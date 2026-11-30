# HCC-AutoEngage: Project Handoff & Architecture Guide

> **Document Version:** 3.1.0 (Phase 2 Git & GitHub Sprint Staged for Launch)  
> **Status:** All Automated Schedulers & Sprints ACTIVE (`AUTOMATION_SUSPENDED = false`)  
> **Verification:** `npm run verify` — repository-wide syntax check + 40 unit tests, green in CI  
> **Sprint Launch Date:** Monday, November 30, 2026 at 09:00 AM IST  
> **Maintainer:** `raju-2313` (`kumbharraju784@gmail.com`)  
> **Repository:** `https://github.com/raju-2313/HCC-AutoEngage.git`  
> **Agent Single Source of Truth:** See [`AGENTS.md`](./AGENTS.md) for full AI agent context

---

## 1. Project Overview & Current Operating Status

**HCC-AutoEngage** is the automated Discord community engagement, timed quiz competition, and gamification engine for the **HackerRank Campus Crew (HCC)**.

### Current Status: Phase 2 Ready for Monday Nov 30 Launch 🚀

- **Upcoming Sprint:** 15-Day Git & GitHub Learning Programme (Nov 30 – Dec 14, 2026).
- **Launch Date & Time:** Monday, November 30, 2026 at 09:00 AM IST.
- **Current Operating State:** **ACTIVE & OPERATIONAL**.
  - `AUTOMATION_SUSPENDED = false` in `src/services/automation/scheduler.js`.
  - Morning concept drop cron runs daily at **09:00 AM IST** in `#💬・general` (`1538470672722952303`).
  - Evening 10-question timed quiz cron runs daily at **08:30 PM (20:30) IST** in `#💬・general` (`1538470672722952303`).
  - Keep-alive heartbeat pings every 5 minutes to prevent container sleep.
  - Teaser message and interactive buttons (`sprint_im_in`, `sprint_remind_me`) are live in `#💬・general`.
  - All 15 days of curriculum (150 quiz questions) are loaded in `learning-content/git-github/`.
  - Database table `git_learning_progress` migrated and reset to clean slate ready for Day 1.

### Phase 1 7-Day Sprint Testing Concluded (Nov 9 – Nov 15, 2026)

- **Sprint Window:** November 9 – November 15, 2026.
- **Sprint Participants:** 30 unique members, 639 total answers submitted, 428 correct answers (67% community accuracy).
- **Official Podium:** 1st: `karan20071` (530 pts), 2nd: `krishnaacharya08` (520 pts), 3rd: `samiksha_2007` (450 pts).

---

## 2. Infrastructure & Verified Channels

- **Runtime:** Container hosted on **Railway** (deploys automatically from `origin/main`).
- **Database:** **Supabase (PostgreSQL)** housing all member accounts, historical attempts, and consolidated balances.
- **Main Quiz / Discussion Channel (`#💬・general`):** `1538470672722952303`
- **Official Announcement Channel (`#📢・announcements`):** `1538470372918165587`
- **Sandbox / Testing Channel (`#autoengage-testing`):** `1567916304118063124`

---

## 3. 7-Day Sprint Summary & Results

All 7 days were executed and completed:

| Date       |  Day  | Topic                  | Total Questions | Status             |
| :--------- | :---: | :--------------------- | :-------------: | :----------------- |
| **Nov 9**  | Day 1 | Python Basics          |       10        | Completed          |
| **Nov 10** | Day 2 | C Programming Basics   |       10        | Completed          |
| **Nov 11** | Day 3 | Loops & Iterations     |       10        | Completed          |
| **Nov 12** | Day 4 | Conditionals & Logic   |       10        | Completed          |
| **Nov 13** | Day 5 | Git & GitHub           |       10        | Completed          |
| **Nov 14** | Day 6 | HTML & Web Foundations |       10        | Completed          |
| **Nov 15** | Day 7 | Tech & Computer Basics |       10        | Completed (Finale) |

### Official Final Podium (Post Bug-Fix Compensation)

- 🥇 **1st Place:** `karan20071` (`846379972134174730`) — **530 pts** · 1,135 XP (41/56 correct, 73% acc)
- 🥈 **2nd Place:** `krishnaacharya08` (`1567817875023073343`) — **520 pts** · 1,115 XP (44/59 correct, 75% acc)
- 🥉 **3rd Place:** `samiksha_2007` (`1554487457192345621`) — **450 pts** · 935 XP (35/42 correct, 83% acc)

---

## 4. Phase 1 Errors Encountered & How They Were Resolved

During Phase 1 sprint testing, four primary system and operational errors were uncovered and systematically fixed:

### Issue 1: Discord 3-Second ACK Timeout on High Concurrency (`(!) This interaction failed`)

- **Root Cause:** When 20+ students tapped answer buttons simultaneously within a 15-second window, backend verification and Supabase RPC transactions occasionally took longer than Discord Gateway's hard 3000ms acknowledgment window before responding. This caused Discord on mobile/desktop to show `(!) This interaction failed` to students, even though they had chosen the right answer.
- **Resolution:**
  1. Ran an exhaustive audit across all 78 questions and 639 submissions in Supabase (`scripts/analyze_gaps_v2.mjs`).
  2. Applied an **Interior Gap Detection algorithm** (identifying participants who answered questions before and after a missing question, proving they were active and experiencing interaction dropouts).
  3. Identified **27 affected participants** and applied atomic compensation (+10 pts / +20 XP per missed interior question, total 1,570 pts / 3,140 XP) to live member balances.
  4. Fairly resolved the leaderboard: `karan20071` (verified with screenshot evidence of interaction failures on Day 7 Q4) rightfully secured 1st place with 530 pts.

### Issue 2: Last-Second Click Race Condition

- **Root Cause:** Clicks submitted with <2 seconds remaining arrived at the server as the question was closing, generating `Quiz is not active for submissions`.
- **Resolution:** Caught `QUIZ_EXPIRED` gracefully in `attempts.js` and `quizService.js`, returning a helpful ephemeral guidance card advising participants to tap with ~3s remaining.

### Issue 3: Announcement Channel Missing Permissions (`DiscordAPIError[50013]: Missing Permissions`)

- **Root Cause:** `#📢・announcements` (`1538470372918165587`) had `@everyone` denied `Send Messages`. The bot lacked an explicit role or permission override allowing message posting in announcements, throwing `Missing Permissions`. Because slash commands defer as ephemeral receipts for admins, the error appeared as a private ephemeral failure box.
- **Resolution:** Added `HCC Moderator` role to `HCC AutoEngage`, hardcoded target channel ID `1538470372918165587`, and verified permissions (`canSend: true`, `canEmbed: true`, `canMention: true`).

### Issue 4: Railway Malformed Environment Variable

- **Root Cause:** Railway environment configuration contained a clipped ID (`567916304118063124` missing the leading `1`), overriding code fallbacks and causing `Channel Not Found`.
- **Resolution:** Hardcoded verified channel constants in `src/commands/admin.js` to ensure the bot directly targets `#📢・announcements` without relying on erroneous environment variables, and added an optional `channel:` slash command picker.

---

## 5. Automation Control (Phase 2 Active)

The suspension used during the Nov 16 – Nov 29 standby window has been lifted. Current state:

1. **`AUTOMATION_SUSPENDED = false`** in `src/services/automation/scheduler.js`.
2. **`initScheduler()`** registers all recurring jobs (morning card, evening quiz, auto-close, streak maintenance, monthly crowning, keep-alive, weekly sticker/emoji discovery).
3. **`reconcileMissedJobsOnStartup()`** runs on every container boot, recovering a quiz missed during downtime.
4. **Weekly leaderboard broadcasts** remain manually triggered via `/admin announce leaderboard` and `/admin announce weekly` (the weekly cron is intentionally commented out).

**To pause everything again** (e.g. between programmes): set `AUTOMATION_SUSPENDED = true`, redeploy, and confirm the log line `[AUTOMATION SUSPENDED] … All automated cron jobs and background checkers are suspended.` Individual jobs also honour `options.force` for manual admin triggers.

---

## 6. Project Directory Structure

```
HCC-AutoEngage/
├── .github/workflows/          # CI and Dependabot workflows
├── migrations/                 # PostgreSQL database schemas
├── src/
│   ├── bot/
│   │   └── client.js           # Discord client bootstrap & intent configuration
│   ├── commands/               # Slash command handlers (/profile, /leaderboard, /quiz, /admin, /purge)
│   ├── config/
│   │   └── index.js            # Central environment variables & channel ID resolution
│   ├── database/
│   │   ├── client.js           # Supabase client instantiation
│   │   └── queries/            # Data access layer (attempts, members, quizzes, quizSessions)
│   ├── data/question-banks/    # Curated JSON question sets for Days 1–7
│   ├── events/                 # Discord gateway event handlers (interactionCreate, ready)
│   ├── scripts/                # Diagnostic, testing, and manual run utilities
│   ├── services/
│   │   ├── automation/         # scheduler.js (node-cron daily drops at 20:30 IST)
│   │   ├── quiz/               # dailyTimedSessionEngine.js, quizService.js, sessionQuestionManager.js
│   │   └── recognition/        # engagementScoringService.js, weeklyAnnouncementService.js
│   └── utils/                  # logger.js, embeds.js, leaderboardTips.js
├── .env                        # Local environment secrets (DO NOT COMMIT)
├── .env.example                # Documented configuration template
├── Dockerfile                  # Production container definition
├── package.json                # Dependencies and project scripts
└── PROJECT_HANDOFF.md          # This documentation file
```

---

## 7. Instructions for Opening in a New Workspace / Drive

When moving this folder to another disk (e.g., `D:\HCC-AutoEngage`):

1. **Verify Hidden Files**: Ensure `.env` and `.git/` were transferred successfully.
2. **Open in VS Code**: `File ➜ Open Folder...` and select the new location.
3. **Verify Dependencies**:
   ```bash
   npm install
   ```
4. **Verify Git Credentials**:
   ```bash
   git config user.name   # Should return: raju-2313
   git config user.email  # Should return: kumbharraju784@gmail.com
   git status             # Should be clean and on branch main
   ```
5. **Quick Verification Script**:

   ```bash
   # Confirms the Phase 2 calendar resolves days 1-15 from the configured start date
   node -e "import('./src/services/learning/gitLearningManager.js').then(m => console.log('Day 1 =', m.calculateProgrammeDay('2026-11-30','2026-11-30'), '| Day 15 =', m.calculateProgrammeDay('2026-11-30','2026-12-14')))"
   ```

   _(Expected output: `Day 1 = 1 | Day 15 = 15`)_

6. **Run the test suite before pushing** (this is what CI enforces):
   ```bash
   npm run verify
   ```

---

_Handoff complete. The automated engine on Railway is self-sufficient and will execute all remaining days automatically at 20:30 IST._
