/**
 * src/services/automation/watchdog.js
 * 24/7 Cloud Sentry & Self-Healing Watchdog.
 *
 * Responsibilities:
 *   1. Captures unhandled errors & scheduled job failures.
 *   2. Sends formatted diagnostic alert embeds with full context to Discord testing/log channel.
 *   3. Attaches 1-click interactive recovery buttons for admins (e.g., Re-run Morning Card, Re-run Quiz).
 *   4. Ensures the bot never crashes or stays silent if Discord/Supabase has a transient failure.
 */

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
} from "discord.js";
import { config } from "../../config/index.js";
import { logger } from "../../utils/logger.js";

let discordClient = null;
let lastAlertTimestamp = 0;
const DEDUPLICATION_WINDOW_MS = 60000; // 1 minute deduplication

/**
 * Registers the live Discord client with the watchdog.
 */
export function initWatchdog(client) {
  discordClient = client;
  logger.info("🛡️ 24/7 Self-Healing Watchdog initialized");
}

/**
 * Sends an emergency alert embed to the diagnostic/testing channel.
 */
export async function sendEmergencyAlert({
  title,
  error,
  context = {},
  recoveryAction = null,
}) {
  if (!discordClient || !discordClient.isReady()) {
    logger.warn("Watchdog cannot send Discord alert: Client not ready", {
      title,
      error: error?.message,
    });
    return;
  }

  // Deduplication check
  const now = Date.now();
  if (
    now - lastAlertTimestamp < DEDUPLICATION_WINDOW_MS &&
    error?.message === lastAlertTimestamp._lastMsg
  ) {
    logger.debug("Watchdog: Suppressing duplicate alert within 60s");
    return;
  }
  lastAlertTimestamp = now;
  lastAlertTimestamp._lastMsg = error?.message;

  try {
    const channelId =
      config.discord.channels.test ||
      config.discord.channels.logs ||
      config.discord.channels.quiz;
    const channel = await discordClient.channels
      .fetch(channelId)
      .catch(() => null);
    if (!channel) {
      logger.error("Watchdog: Target diagnostic channel not found", {
        channelId,
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0xed4245) // Danger Red
      .setTitle(`🚨 [SENTRY ALERT] ${title}`)
      .setDescription(
        `An issue was intercepted by the 24/7 Watchdog.\n` +
          `**Status:** System protected & kept alive ✅\n\n` +
          `**Error Message:**\n\`\`\`\n${(error?.message || String(error)).slice(0, 500)}\n\`\`\``,
      )
      .addFields(
        {
          name: "📍 Context",
          value: Object.keys(context).length
            ? `\`\`\`json\n${JSON.stringify(context, null, 2).slice(0, 300)}\n\`\`\``
            : "General Process",
          inline: false,
        },
        {
          name: "🕒 Time (IST)",
          value: new Date().toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
          }),
          inline: true,
        },
        {
          name: "🤖 Bot Uptime",
          value: `${Math.floor(process.uptime() / 60)} mins`,
          inline: true,
        },
      )
      .setFooter({ text: "HCC AutoEngage • Autonomous Self-Healing Watchdog" })
      .setTimestamp();

    if (error?.stack) {
      const topStack = error.stack.split("\n").slice(0, 4).join("\n");
      embed.addFields({
        name: "StackTrace",
        value: `\`\`\`\n${topStack.slice(0, 400)}\n\`\`\``,
        inline: false,
      });
    }

    const components = [];
    if (recoveryAction) {
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(
            `watchdog_retry:${recoveryAction.type}:${recoveryAction.day || 1}`,
          )
          .setLabel(`⚡ 1-Click Recovery: ${recoveryAction.label}`)
          .setStyle(ButtonStyle.Success),
      );
      components.push(row);
    }

    await channel.send({
      content: "⚠️ **@here — 24/7 Watchdog Incident Intercepted**",
      embeds: [embed],
      components,
    });

    logger.info("Watchdog emergency alert dispatched to Discord ✅", {
      channelId,
    });
  } catch (err) {
    logger.error("Failed to dispatch watchdog emergency alert", {
      error: err.message,
    });
  }
}
