/**
 * test/learning-programme.test.js
 * Behaviour of the Git & GitHub programme calendar and question conversion.
 * These are the functions that decide whether a live drop happens on the
 * correct day, so they are tested against fixed dates rather than the clock.
 */

import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  calculateProgrammeDay,
  getGitProgrammeQuestionBank,
  buildMorningAnnouncementPayload,
  getGitDayPackage,
} from "../src/services/learning/gitLearningManager.js";

const START = "2026-11-30";

describe("calculateProgrammeDay", () => {
  test("returns null before the launch date", () => {
    assert.equal(calculateProgrammeDay(START, "2026-11-29"), null);
  });

  test("returns day 1 on the launch date", () => {
    assert.equal(calculateProgrammeDay(START, "2026-11-30"), 1);
  });

  test("advances one day at a time across a month boundary", () => {
    assert.equal(calculateProgrammeDay(START, "2026-12-01"), 2);
    assert.equal(calculateProgrammeDay(START, "2026-12-02"), 3);
  });

  test("returns day 15 on the final day of the programme", () => {
    assert.equal(calculateProgrammeDay(START, "2026-12-14"), 15);
  });

  test("returns null the day after the programme ends", () => {
    assert.equal(calculateProgrammeDay(START, "2026-12-15"), null);
  });

  test("falls back to the configured start date when none is supplied", () => {
    // setup.js pins GIT_PROGRAMME_START_DATE to 2026-11-30
    assert.equal(calculateProgrammeDay(undefined, "2026-12-02"), 3);
  });

  test("returns null when no start date is available at all", () => {
    assert.equal(calculateProgrammeDay("", "2026-12-02"), null);
  });
});

describe("getGitProgrammeQuestionBank", () => {
  test("converts a day package into the timed-session question shape", () => {
    const bank = getGitProgrammeQuestionBank(1);
    const source = getGitDayPackage(1);

    assert.equal(bank.meta.dayNumber, 1);
    assert.equal(bank.meta.isGitProgramme, true);
    assert.equal(bank.meta.totalQuestions, 10);
    assert.equal(bank.questions.length, source.quiz.questions.length);

    for (const question of bank.questions) {
      assert.equal(
        question.options.length,
        4,
        `question ${question.id} must offer four options`,
      );
      assert.deepEqual(
        question.options.map((option) => option.id),
        ["A", "B", "C", "D"],
      );
      assert.ok(["A", "B", "C", "D"].includes(question.correctOption));
      assert.ok(question.pointsReward > 0);
      assert.ok(question.xpReward > 0);
      assert.equal(typeof question.questionText, "string");
      assert.ok(question.questionText.length > 0);
    }
  });

  test("uses the 15 second per-question limit the sprint depends on", () => {
    const bank = getGitProgrammeQuestionBank(8);
    for (const question of bank.questions) {
      assert.equal(question.timeLimitSeconds, 15);
    }
  });
});

describe("buildMorningAnnouncementPayload", () => {
  test("announces the correct day and pings the community", () => {
    const payload = buildMorningAnnouncementPayload(1);

    assert.match(payload.content, /Day 01/);
    assert.match(payload.content, /@everyone/);
    assert.equal(payload.embeds.length, 1);
    assert.match(payload.embeds[0].data.title, /DAY 01 OF 15/);
  });

  test("ships the four self-report buttons used by the tracker", () => {
    const payload = buildMorningAnnouncementPayload(15);
    const statusRow = payload.components.at(-1);

    assert.equal(statusRow.components.length, 4);
    assert.deepEqual(
      statusRow.components.map((button) => button.data.custom_id),
      [
        "gitlearn:status:15:in_progress",
        "gitlearn:status:15:completed",
        "gitlearn:status:15:need_help",
        "gitlearn:task:15",
      ],
    );
  });
});
