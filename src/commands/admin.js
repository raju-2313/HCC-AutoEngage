/**
 * src/commands/admin.js
 * Comprehensive Administrative Suite (Phase 6).
 *
 * Restricted to members with Administrator permissions or the designated 'HCC Admin' role.
 *
 * Subcommands:
 *   - /admin stats                     : High-level community engagement metrics
 *   - /admin quiz publish [question_id]: Manually publish a daily quiz
 *   - /admin quiz close                : Force close the active quiz
 *   - /admin points grant <user> <points> [xp] [reason] : Manually award points/XP
 *   - /admin announce winners          : Force calculate and announce monthly champions
 *   - /admin streak reset <user>       : Reset a member's daily streak
 */

import {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  MessageFlags,
} from "discord.js";
import { isAdmin } from "../utils/permissions.js";
import { COLORS, errorEmbed, successEmbed } from "../utils/embeds.js";
import { logger } from "../utils/logger.js";
import { config } from "../config/index.js";
import {
  getServerMemberStats,
  updateMemberPoints,
  resetMemberStreak,
  getMemberByDiscordId,
  upsertMember,
} from "../database/queries/members.js";
import {
  getEngagementScoreSettings,
  setEngagementChannelSettings,
  getAllEngagementChannelSettings,
  awardCommunityContribution,
  fetchEngagementLeaderboard,
} from "../database/queries/engagement.js";
import { getActiveQuiz, closeQuiz } from "../database/queries/quizzes.js";
import { publishDailyQuiz } from "../services/quiz/quizService.js";
import { QUESTION_BANK } from "../services/quiz/questionBank.js";
import { runMonthlyWinnerJob } from "../services/automation/scheduler.js";
import { postWeeklyAnnouncement } from "../services/recognition/weeklyAnnouncementService.js";
import { logActivity } from "../database/queries/logs.js";
import { executePurge } from "./purge.js";
import { getTopMembersByPoints } from "../database/queries/leaderboard.js";
import { supabaseAdmin } from "../database/client.js";

const HR = "┄".repeat(28);

export const data = new SlashCommandBuilder()
  .setName("admin")
  .setDescription("HCC AutoEngage administrative and moderator commands.")
  .addSubcommand((sub) =>
    sub
      .setName("stats")
      .setDescription(
        "View server-wide community engagement and quiz metrics.",
      ),
  )
  .addSubcommand((sub) =>
    sub
      .setName("purge")
      .setDescription(
        "Purge messages sent exclusively by this bot in this channel.",
      )
      .addIntegerOption((opt) =>
        opt
          .setName("amount")
          .setDescription(
            "Number of bot messages to delete (1-100). Default is 50.",
          )
          .setMinValue(1)
          .setMaxValue(100)
          .setRequired(false),
      ),
  )
  .addSubcommandGroup((group) =>
    group
      .setName("quiz")
      .setDescription("Administrative quiz management.")
      .addSubcommand((sub) =>
        sub
          .setName("publish")
          .setDescription("Publish a daily quiz challenge immediately.")
          .addStringOption((opt) =>
            opt
              .setName("question_id")
              .setDescription(
                "Optional specific Question Bank ID (e.g. js-001, dsa-001)",
              )
              .setRequired(false),
          ),
      )
      .addSubcommand((sub) =>
        sub.setName("close").setDescription("Close the currently active quiz."),
      ),
  )
  .addSubcommand((sub) =>
    sub
      .setName("points")
      .setDescription("Grant or adjust points and XP for a member.")
      .addUserOption((opt) =>
        opt.setName("user").setDescription("Target member").setRequired(true),
      )
      .addIntegerOption((opt) =>
        opt
          .setName("amount")
          .setDescription("Points to award (positive or negative)")
          .setRequired(true),
      )
      .addIntegerOption((opt) =>
        opt
          .setName("xp")
          .setDescription("XP to award (default: 2x points)")
          .setRequired(false),
      )
      .addStringOption((opt) =>
        opt
          .setName("reason")
          .setDescription("Reason for granting points")
          .setRequired(false),
      ),
  )
  .addSubcommandGroup((group) =>
    group
      .setName("announce")
      .setDescription("Trigger server-wide community announcements.")
      .addSubcommand((sub) =>
        sub
          .setName("weekly")
          .setDescription(
            "Broadcast the official Weekly Community Engagement Digest & Honors.",
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("winners")
          .setDescription("Calculate and post this month's champion podium."),
      )
      .addSubcommand((sub) =>
        sub
          .setName("leaderboard")
          .setDescription(
            "📢 Post the official 7-Day Sprint Final Leaderboard with @everyone ping.",
          )
          .addChannelOption((opt) =>
            opt
              .setName("channel")
              .setDescription(
                "Channel to broadcast to (defaults to #📢・announcements)",
              )
              .setRequired(false),
          )
          .addBooleanOption((opt) =>
            opt
              .setName("ping_everyone")
              .setDescription(
                "Ping @everyone with the announcement? (default: true)",
              )
              .setRequired(false),
          )
          .addIntegerOption((opt) =>
            opt
              .setName("top")
              .setDescription(
                "How many top participants to show (default: 10, max: 30)",
              )
              .setMinValue(3)
              .setMaxValue(30)
              .setRequired(false),
          ),
      ),
  )
  .addSubcommandGroup((group) =>
    group
      .setName("streak")
      .setDescription("Member streak management.")
      .addSubcommand((sub) =>
        sub
          .setName("reset")
          .setDescription("Reset a member's daily streak to 0.")
          .addUserOption((opt) =>
            opt
              .setName("user")
              .setDescription("Target member")
              .setRequired(true),
          ),
      ),
  )
  .addSubcommandGroup((group) =>
    group
      .setName("engagement")
      .setDescription("Community engagement engine administration.")
      .addSubcommand((sub) =>
        sub
          .setName("stats")
          .setDescription("View server-wide community engagement metrics."),
      )
      .addSubcommand((sub) =>
        sub
          .setName("settings")
          .setDescription("View active scoring weights and daily caps."),
      )
      .addSubcommand((sub) =>
        sub
          .setName("channels")
          .setDescription(
            "Configure channel category and engagement multiplier.",
          )
          .addChannelOption((opt) =>
            opt
              .setName("channel")
              .setDescription("Channel to configure")
              .setRequired(true),
          )
          .addStringOption((opt) =>
            opt
              .setName("category")
              .setDescription("Engagement category")
              .addChoices(
                { name: "Learning (1.5x)", value: "learning" },
                { name: "Technical Discussion (1.25x)", value: "technical" },
                { name: "General Community (1.0x)", value: "general" },
                { name: "Projects (1.25x)", value: "projects" },
                { name: "Events (1.5x)", value: "events" },
                { name: "Excluded (0x - No Points)", value: "excluded" },
              )
              .setRequired(true),
          )
          .addNumberOption((opt) =>
            opt
              .setName("multiplier")
              .setDescription("Custom multiplier (e.g. 1.25, 0.0)")
              .setRequired(false),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("award")
          .setDescription("Award verified contribution points to a member.")
          .addUserOption((opt) =>
            opt
              .setName("user")
              .setDescription("Recipient member")
              .setRequired(true),
          )
          .addIntegerOption((opt) =>
            opt
              .setName("points")
              .setDescription("Points to award (e.g. 15, 25)")
              .setRequired(true),
          )
          .addStringOption((opt) =>
            opt
              .setName("reason")
              .setDescription("Reason for contribution award")
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName("recalculate")
          .setDescription(
            "Recalculate engagement leaderboards across all members.",
          ),
      ),
  )
  .addSubcommand((sub) =>
    sub
      .setName("learning")
      .setDescription(
        "View participant progress for the 15-Day Git & GitHub Learning Programme.",
      )
      .addIntegerOption((opt) =>
        opt
          .setName("day")
          .setDescription("Programme day (1–15, defaults to current day)")
          .setMinValue(1)
          .setMaxValue(15)
          .setRequired(false),
      )
      .addStringOption((opt) =>
        opt
          .setName("status")
          .setDescription("Filter by learning status")
          .setRequired(false)
          .addChoices(
            { name: "All Statuses", value: "all" },
            { name: "🟡 In Progress", value: "in_progress" },
            { name: "🟢 Completed", value: "completed" },
            { name: "❓ Need Help", value: "need_help" },
          ),
      ),
  );

export async function execute(interaction) {
  // Permission verification
  if (!isAdmin(interaction)) {
    return interaction.reply({
      embeds: [
        errorEmbed(
          "Access Denied",
          `You need Administrator permissions or the designated \`${config.app.adminRoleName}\` role to execute this command.`,
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
  }

  const group = interaction.options.getSubcommandGroup(false);
  const sub = interaction.options.getSubcommand();

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    // ── 0. /admin purge ───────────────────────────────────────────────────────
    if (!group && sub === "purge") {
      const amount = interaction.options.getInteger("amount") || 50;
      return executePurge(interaction, amount);
    }

    // ── 0b. /admin learning ────────────────────────────────────────────────────
    if (!group && sub === "learning") {
      const day = interaction.options.getInteger("day");
      const status = interaction.options.getString("status");
      const { buildAdminProgressEmbed } =
        await import("../services/learning/gitLearningManager.js");
      const embed = await buildAdminProgressEmbed({
        client: interaction.client,
        day,
        status,
      });
      return interaction.editReply({ embeds: [embed] });
    }

    // ── 1. /admin stats ───────────────────────────────────────────────────────
    if (!group && sub === "stats") {
      const stats = await getServerMemberStats();

      const embed = new EmbedBuilder()
        .setColor(COLORS.primary)
        .setTitle("📊  HCC AutoEngage — Server Health & Metrics")
        .setDescription(
          `> Administrative overview for **${interaction.guild?.name || "HCC Server"}**\n${HR}`,
        )
        .addFields(
          {
            name: "👥  Registered Members",
            value: `**${stats.totalMembers}** profiles`,
            inline: true,
          },
          {
            name: "🔥  Active Streaks",
            value: `**${stats.activeStreaks}** members`,
            inline: true,
          },
          {
            name: "💰  Points Circulating",
            value: `**${stats.totalPoints}** pts`,
            inline: true,
          },
          {
            name: "⭐  Total XP Earned",
            value: `**${stats.totalXP}** XP`,
            inline: true,
          },
          {
            name: "📚  Quizzes Published",
            value: `**${stats.totalQuizzes}** total`,
            inline: true,
          },
          {
            name: "📝  Total Submissions",
            value: `**${stats.totalAttempts}** attempts`,
            inline: true,
          },
        )
        .setFooter({ text: "HCC AutoEngage • Administrator Panel" })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    // ── 2. /admin quiz publish ────────────────────────────────────────────────
    if (group === "quiz" && sub === "publish") {
      const channelId = config.discord.channels.quiz || interaction.channelId;
      const questionId = interaction.options.getString("question_id");

      let qData = null;
      if (questionId) {
        qData = QUESTION_BANK.find(
          (q) => q.id.toLowerCase() === questionId.toLowerCase(),
        );
        if (!qData) {
          return interaction.editReply({
            embeds: [
              errorEmbed(
                "Question Not Found",
                `No question with ID \`${questionId}\` found in question bank.`,
              ),
            ],
          });
        }
      }

      const result = await publishDailyQuiz({
        client: interaction.client,
        channelId,
        questionData: qData,
      });

      await logActivity("admin_quiz_publish", interaction.user.id, {
        quizId: result.quiz.id,
        channelId,
      });

      return interaction.editReply({
        embeds: [
          successEmbed(
            "Quiz Published Successfully",
            `Quiz **${result.quiz.title}** is now active in <#${channelId}>!`,
          ),
        ],
      });
    }

    // ── 3. /admin quiz close ──────────────────────────────────────────────────
    if (group === "quiz" && sub === "close") {
      const active = await getActiveQuiz();
      if (!active) {
        return interaction.editReply({
          embeds: [
            errorEmbed(
              "No Active Quiz",
              "There is currently no active quiz to close.",
            ),
          ],
        });
      }

      await closeQuiz(active.id);
      await logActivity("admin_quiz_close", interaction.user.id, {
        quizId: active.id,
      });

      return interaction.editReply({
        embeds: [
          successEmbed(
            "Quiz Closed",
            `Active quiz **${active.title}** has been closed.`,
          ),
        ],
      });
    }

    // ── 4. /admin points grant ────────────────────────────────────────────────
    if (!group && sub === "points") {
      const targetUser = interaction.options.getUser("user", true);
      const amount = interaction.options.getInteger("amount", true);
      const xpAmount = interaction.options.getInteger("xp") ?? amount * 2;
      const reason =
        interaction.options.getString("reason") ?? "Admin adjustment";

      // Ensure member exists
      await upsertMember({
        discordId: targetUser.id,
        username: targetUser.username,
        avatarUrl: targetUser.displayAvatarURL(),
      });

      const updated = await updateMemberPoints(
        targetUser.id,
        amount,
        xpAmount,
        `admin:${reason}`,
        null,
        interaction.user.id,
      );

      await logActivity("admin_points_grant", interaction.user.id, {
        targetDiscordId: targetUser.id,
        points: amount,
        xp: xpAmount,
        reason,
      });

      const embed = new EmbedBuilder()
        .setColor(amount >= 0 ? COLORS.success : COLORS.warning)
        .setTitle("✅  Points & XP Adjusted")
        .setDescription(
          `Successfully updated balance for <@${targetUser.id}>!\n${HR}\n\n` +
            `• **Points Delta:** \`${amount >= 0 ? `+${amount}` : amount} pts\`\n` +
            `• **XP Delta:** \`${xpAmount >= 0 ? `+${xpAmount}` : xpAmount} XP\`\n` +
            `• **New Balance:** **${updated.total_points}** pts  ·  **${updated.total_xp}** XP (Level ${updated.level})\n` +
            `• **Reason:** _${reason}_\n` +
            `• **Authorized By:** <@${interaction.user.id}>`,
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    // ── 5. /admin announce weekly & winners ──────────────────────────────────
    if (group === "announce" && sub === "weekly") {
      const result = await postWeeklyAnnouncement({
        client: interaction.client,
      });
      return interaction.editReply({
        embeds: [
          successEmbed(
            "Weekly Announcement Published",
            `Successfully published the official **Weekly Community Engagement Roundup** to <#${result.channelId}>!`,
          ),
        ],
      });
    }

    if (group === "announce" && sub === "winners") {
      const result = await runMonthlyWinnerJob(interaction.client);

      if (!result.success) {
        return interaction.editReply({
          embeds: [
            errorEmbed(
              "Announcement Failed",
              result.error || "Could not process winners.",
            ),
          ],
        });
      }

      await logActivity("admin_announce_winners", interaction.user.id, {
        winnersCount: result.winners?.length || 0,
      });

      return interaction.editReply({
        embeds: [
          successEmbed(
            "Winners Announced",
            `Successfully computed standings and crowned **${result.winners?.length || 0}** champions!`,
          ),
        ],
      });
    }

    // ── 5b. /admin announce leaderboard ──────────────────────────────────────
    if (group === "announce" && sub === "leaderboard") {
      const pingEveryone =
        interaction.options.getBoolean("ping_everyone") ?? true;
      const topN = interaction.options.getInteger("top") ?? 10;

      // Always target the official announcement channel (1538470372918165587) unless explicitly passed
      const chosenChannel = interaction.options.getChannel("channel");
      const targetChannelId = chosenChannel?.id || "1538470372918165587";
      const targetChannel =
        chosenChannel ||
        (await interaction.guild.channels
          .fetch(targetChannelId)
          .catch(() => null)) ||
        interaction.channel;

      if (!targetChannel) {
        return interaction.editReply({
          embeds: [
            errorEmbed(
              "Channel Not Found",
              `Could not find announcement channel \`${targetChannelId}\`.`,
            ),
          ],
        });
      }

      // Check bot permissions in target announcement channel
      const botMember = await interaction.guild.members.fetchMe();
      const perms = targetChannel.permissionsFor(botMember);
      if (!perms || !perms.has(PermissionFlagsBits.SendMessages)) {
        return interaction.editReply({
          embeds: [
            errorEmbed(
              "Missing Bot Permissions",
              `The bot cannot send messages in <#${targetChannel.id}> because **Send Messages** permission is disabled for the bot in that channel.\n\n` +
                `**How to fix:**\n` +
                `1. Right-click the **HCC AutoEngage** bot in the server member list → **Roles** → add the **HCC Moderator** role.\n` +
                `*OR*\n` +
                `2. Go to <#${targetChannel.id}> Channel Settings (⚙️) → **Permissions** → Add **HCC AutoEngage** → Set **Send Messages** & **Embed Links** to **✅ Allow**.`,
            ),
          ],
        });
      }

      // Fetch live leaderboard from DB (sorted by total_points DESC, total_xp DESC)
      const allMembers = await getTopMembersByPoints(30);

      // Also fetch attempt stats per member for the sprint period (Nov 9-15)
      const { data: attempts } = await supabaseAdmin
        .from("quiz_attempts")
        .select("discord_id, is_correct")
        .gte("submitted_at", "2026-11-09T00:00:00.000Z")
        .lte("submitted_at", "2026-11-15T23:59:59.000Z");

      const statsByDid = {};
      (attempts || []).forEach((a) => {
        if (!statsByDid[a.discord_id])
          statsByDid[a.discord_id] = { total: 0, correct: 0 };
        statsByDid[a.discord_id].total++;
        if (a.is_correct) statsByDid[a.discord_id].correct++;
      });

      const sprintIds = new Set(Object.keys(statsByDid));
      // Filter to only sprint participants, re-sort
      const sprintMembers = allMembers
        .filter((m) => sprintIds.has(m.discord_id))
        .sort(
          (a, b) => b.total_points - a.total_points || b.total_xp - a.total_xp,
        );

      const top = sprintMembers.slice(0, topN);

      // ── Build the embed ──────────────────────────────────────────────────────
      const RANK_ICONS = ["🥇", "🥈", "🥉"];
      const RANK_LABELS = { 1: "1st Place", 2: "2nd Place", 3: "3rd Place" };

      // Top 3 podium string
      const podiumLines = top
        .slice(0, 3)
        .map((m, i) => {
          const s = statsByDid[m.discord_id] || { total: 0, correct: 0 };
          const acc = s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0;
          return (
            `${RANK_ICONS[i]} **${RANK_LABELS[i + 1]}** — <@${m.discord_id}>\n` +
            `┣ **${m.total_points} pts** · ${m.total_xp} XP · ${s.correct}/${s.total} correct (${acc}% acc)`
          );
        })
        .join("\n\n");

      // Full table rows #4 onwards
      const tableRows = top
        .slice(3)
        .map((m, i) => {
          const rank = i + 4;
          const s = statsByDid[m.discord_id] || { total: 0, correct: 0 };
          const acc = s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0;
          return `\`#${String(rank).padStart(2)}\` <@${m.discord_id}> — **${m.total_points} pts** · ${s.correct}/${s.total} ✅ · ${acc}%`;
        })
        .join("\n");

      const embed = new EmbedBuilder()
        .setColor(0xffd700) // Gold
        .setTitle(
          "🏆  HackerRank Campus Community — 7-Day Sprint Final Results!",
        )
        .setDescription(
          `> **Sprint Period:** Nov 9 – Nov 15, 2026\n` +
            `> *Official standings and winners for the 7-Day Learning Sprint.*\n` +
            `┄`.repeat(28),
        )
        .addFields(
          {
            name: "🎖️  Podium",
            value: podiumLines,
            inline: false,
          },
          ...(tableRows
            ? [
                {
                  name: `📋  Full Rankings (#4 – #${topN})`,
                  value: tableRows,
                  inline: false,
                },
              ]
            : []),
        )
        .setFooter({ text: "HCC AutoEngage • Final Official Results" })
        .setTimestamp();

      // Post the PUBLIC announcement directly to the announcement channel
      const pingContent = pingEveryone ? "@everyone\n" : "";

      const sentMsg = await targetChannel.send({
        content:
          pingContent +
          "━".repeat(36) +
          "\n" +
          "🚨  **THE 7-DAY SPRINT HAS CONCLUDED!** 🚨\n" +
          "━".repeat(36),
        embeds: [embed],
      });

      await logActivity("admin_announce_leaderboard", interaction.user.id, {
        channelId: targetChannel.id,
        messageId: sentMsg.id,
        participantsShown: top.length,
        pingEveryone,
      });

      return interaction.editReply({
        embeds: [
          successEmbed(
            "Final Leaderboard Announced",
            `Successfully published the public **7-Day Sprint Final Leaderboard** to <#${targetChannel.id}> with ${pingEveryone ? "@everyone ping" : "no @everyone ping"}!\n\n` +
              `• **Channel:** <#${targetChannel.id}>\n` +
              `• **Message Link:** [Jump to Announcement](${sentMsg.url})\n` +
              `• **Top Participants Shown:** ${top.length} of ${sprintMembers.length}`,
          ),
        ],
      });
    }

    // ── 6. /admin streak reset ────────────────────────────────────────────────
    if (group === "streak" && sub === "reset") {
      const targetUser = interaction.options.getUser("user", true);
      const member = await getMemberByDiscordId(targetUser.id);

      if (!member) {
        return interaction.editReply({
          embeds: [
            errorEmbed(
              "Member Not Found",
              `No profile found for <@${targetUser.id}>.`,
            ),
          ],
        });
      }

      await resetMemberStreak(targetUser.id);
      await logActivity("admin_streak_reset", interaction.user.id, {
        targetDiscordId: targetUser.id,
      });

      return interaction.editReply({
        embeds: [
          successEmbed(
            "Streak Reset",
            `Daily streak for <@${targetUser.id}> has been reset to **0 days** (Max streak of ${member.streak_max} preserved).`,
          ),
        ],
      });
    }

    // ── 7. /admin engagement ... ──────────────────────────────────────────────
    if (group === "engagement") {
      if (sub === "settings") {
        const settings = await getEngagementScoreSettings();
        const s = settings || {
          learning_weight: 0.4,
          text_weight: 0.25,
          voice_weight: 0.15,
          reaction_weight: 0.1,
          contribution_weight: 0.1,
          text_daily_cap: 50,
          reaction_daily_cap: 20,
          voice_daily_cap: 45,
          contribution_daily_cap: 50,
          voice_min_session_seconds: 120,
          text_cooldown_seconds: 45,
        };

        const embed = new EmbedBuilder()
          .setColor(COLORS.info)
          .setTitle("⚙️  Community Engagement Scoring Weights & Limits")
          .setDescription(
            `> Live parameters configuring the overall leaderboard\n${HR}`,
          )
          .addFields(
            {
              name: "⚖️  Category Weights (Total 100%)",
              value: [
                `• **Learning & Challenges:** \`${Math.round(s.learning_weight * 100)}%\``,
                `• **Text Channel Participation:** \`${Math.round(s.text_weight * 100)}%\``,
                `• **Voice Study Sessions:** \`${Math.round(s.voice_weight * 100)}%\``,
                `• **Reactions & Peer Support:** \`${Math.round(s.reaction_weight * 100)}%\``,
                `• **Community Contributions:** \`${Math.round(s.contribution_weight * 100)}%\``,
              ].join("\n"),
              inline: false,
            },
            {
              name: "🛡️  Daily Scoring Caps",
              value: [
                `• **Text Daily Cap:** \`${s.text_daily_cap} pts/day\``,
                `• **Reaction Daily Cap:** \`${s.reaction_daily_cap} pts/day\``,
                `• **Voice Daily Cap:** \`${s.voice_daily_cap} pts/day\` (90 mins max)`,
                `• **Contribution Cap:** \`${s.contribution_daily_cap} pts/day\``,
              ].join("\n"),
              inline: true,
            },
            {
              name: "⏱️  Cooldowns & Minimums",
              value: [
                `• **Text Cooldown:** \`${s.text_cooldown_seconds}s\` between messages`,
                `• **Voice Minimum:** \`${s.voice_min_session_seconds}s\` session threshold`,
              ].join("\n"),
              inline: true,
            },
          )
          .setFooter({
            text: "HCC AutoEngage • Configurable Engagement Parameters",
          })
          .setTimestamp();

        return interaction.editReply({ embeds: [embed] });
      }

      if (sub === "channels") {
        const targetChannel = interaction.options.getChannel("channel", true);
        const category = interaction.options.getString("category", true);
        const multiplier =
          interaction.options.getNumber("multiplier") ??
          (category === "excluded"
            ? 0.0
            : category === "learning" || category === "events"
              ? 1.5
              : 1.0);

        await setEngagementChannelSettings({
          channelId: targetChannel.id,
          channelName: targetChannel.name,
          category,
          multiplier,
          isEnabled: category !== "excluded",
        });

        await logActivity(
          "admin_engagement_channel_config",
          interaction.user.id,
          {
            channelId: targetChannel.id,
            category,
            multiplier,
          },
        );

        return interaction.editReply({
          embeds: [
            successEmbed(
              "Channel Settings Updated",
              `Channel <#${targetChannel.id}> is now configured as **${category.toUpperCase()}** (Multiplier: \`${multiplier}x\`).`,
            ),
          ],
        });
      }

      if (sub === "award") {
        const targetUser = interaction.options.getUser("user", true);
        const points = interaction.options.getInteger("points", true);
        const reason = interaction.options.getString("reason", true);

        await awardCommunityContribution({
          recipientDiscordId: targetUser.id,
          recipientUsername: targetUser.username,
          giverDiscordId: interaction.user.id,
          type: "moderator_award",
          points,
          reason,
          channelId: interaction.channelId,
        });

        await logActivity("admin_contribution_award", interaction.user.id, {
          targetDiscordId: targetUser.id,
          points,
          reason,
        });

        const embed = new EmbedBuilder()
          .setColor(COLORS.success)
          .setTitle("🏅  Verified Contribution Awarded")
          .setDescription(
            `Successfully awarded **+${points} Contribution Points** & **+${points * 2} XP** to <@${targetUser.id}>!\n\n` +
              `• **Reason:** _${reason}_\n` +
              `• **Awarded By:** <@${interaction.user.id}>`,
          )
          .setTimestamp();

        return interaction.editReply({ embeds: [embed] });
      }

      if (sub === "recalculate" || sub === "stats") {
        const leaderboard = await fetchEngagementLeaderboard("weekly", 5).catch(
          () => [],
        );
        const channels = await getAllEngagementChannelSettings().catch(
          () => [],
        );

        const embed = new EmbedBuilder()
          .setColor(0x5865f2)
          .setTitle("📊  Community Engagement Status & Health")
          .setDescription(`> Server-wide engagement engine overview\n${HR}`)
          .addFields(
            {
              name: "🎛️  Configured Channels",
              value:
                channels.length > 0
                  ? channels
                      .map(
                        (c) =>
                          `<#${c.channel_id}> — \`${c.category}\` (\`${c.multiplier}x\`)`,
                      )
                      .join("\n")
                  : "*No custom channel rules configured yet — all channels earn default 1.0x points.*",
              inline: false,
            },
            {
              name: "🌟  Top Weekly Engagement Leaders",
              value:
                leaderboard.length > 0
                  ? leaderboard
                      .map(
                        (r, i) =>
                          `**#${i + 1}** <@${r.discord_id}> — **${r.overall_score} Score**`,
                      )
                      .join("\n")
                  : "*No engagement scores recorded yet for this week.*",
              inline: false,
            },
          )
          .setFooter({ text: "HCC AutoEngage • Engagement Engine" })
          .setTimestamp();

        return interaction.editReply({ embeds: [embed] });
      }
    }

    return interaction.editReply({ content: "Unknown admin subcommand." });
  } catch (err) {
    logger.error("Error executing admin command", {
      group,
      sub,
      error: err.message,
      stack: err.stack,
    });
    return interaction.editReply({
      embeds: [
        errorEmbed("Command Error", `An error occurred: \`${err.message}\``),
      ],
    });
  }
}
