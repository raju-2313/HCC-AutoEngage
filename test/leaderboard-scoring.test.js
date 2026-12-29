import test from "node:test";
import assert from "node:assert/strict";

import { computeEngagementRankings } from "../src/database/queries/engagement.js";

test("computeEngagementRankings scales learning benchmark dynamically past 80 pts", () => {
  const members = [
    { id: "m1", discord_id: "1001", username: "top_learner" },
    { id: "m2", discord_id: "1002", username: "one_quiz_user" },
  ];

  // m1 earned 570 quiz pts across multiple days; m2 earned 80 pts in one quiz
  const learningRows = [
    { member_id: "m1", amount: 570 },
    { member_id: "m2", amount: 80 },
  ];

  const ranked = computeEngagementRankings({
    members,
    learningRows,
    limit: 10,
  });

  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].discord_id, "1001");
  assert.equal(ranked[0].quiz_points, 570);
  assert.equal(ranked[0].learning_score, 100);
  assert.equal(ranked[0].overall_score, 40);

  // m2 must NOT be saturated at 100% when m1 has 570 pts
  assert.equal(ranked[1].discord_id, "1002");
  assert.equal(ranked[1].quiz_points, 80);
  assert.ok(ranked[1].learning_score < 20);
  assert.ok(ranked[1].overall_score < ranked[0].overall_score);
});

test("computeEngagementRankings applies 1.05x synergy bonus when 4+ categories are active", () => {
  const members = [{ id: "m1", discord_id: "2001", username: "all_rounder" }];
  const ranked = computeEngagementRankings({
    members,
    learningRows: [{ member_id: "m1", amount: 80 }],
    dailyStatsRows: [
      {
        member_id: "m1",
        text_points: 120,
        reaction_points: 30,
        voice_points: 60,
      },
    ],
    contribRows: [],
    limit: 10,
  });

  // 4 active categories: 40 + 25 + 10 + 15 = 90 * 1.05 = 94.5
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].overall_score, 94.5);
});
