/**
 * src/commands/leaderboard.js
 * Single unified /leaderboard command for the entire HCC community.
 *
 * Ranks all members on a single live All-Time leaderboard across Learning (40%),
 * Discussions (25%), Voice (15%), Reactions (10%), and Contributions (10%).
 */

import { SlashCommandBuilder, MessageFlags } from "discord.js";
import { buildOverallLeaderboardEmbed } from "../services/recognition/engagementScoringService.js";
import { errorEmbed } from "../utils/embeds.js";
import { logger } from "../utils/logger.js";

export const data = new SlashCommandBuilder()
  .setName("leaderboard")
  .setDescription(
    "View the official HCC all-time community engagement leaderboard.",
  );

export async function execute(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const embed = await buildOverallLeaderboardEmbed("all_time");

    await interaction.editReply({
      embeds: [embed],
      components: [],
    });
  } catch (err) {
    logger.error("Error executing /leaderboard", {
      error: err.message,
      stack: err.stack,
    });
    await interaction.editReply({
      embeds: [
        errorEmbed(
          "Leaderboard Unavailable",
          "Could not load community standings right now. Please try again later.",
        ),
      ],
    });
  }
}
