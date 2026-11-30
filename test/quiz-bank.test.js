/**
 * test/quiz-bank.test.js
 * Integrity of the curated question bank and the Asia/Kolkata date helpers
 * used to pick the quiz of the day.
 */

import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  QUESTION_BANK,
  SCHEDULED_QUESTIONS,
  getQuestionById,
  getQuestionsByFilter,
  getRandomSampleQuestions,
  getDailyQuestion,
  getKolkataDateString,
} from "../src/services/quiz/questionBank.js";

describe("QUESTION_BANK", () => {
  test("question ids are unique", () => {
    const ids = QUESTION_BANK.map((question) => question.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  test("every question is answerable and scored", () => {
    for (const question of QUESTION_BANK) {
      assert.ok(
        ["beginner", "advanced"].includes(question.difficulty),
        `bad difficulty on ${question.id}`,
      );
      assert.equal(question.options.length, 4, `bad options on ${question.id}`);
      assert.deepEqual(
        question.options.map((option) => option.id),
        ["A", "B", "C", "D"],
      );
      assert.ok(
        question.options.some((option) => option.id === question.correctOption),
        `correct option ${question.correctOption} missing on ${question.id}`,
      );
      assert.ok(question.pointsReward > 0);
      assert.ok(question.xpReward > 0);
      assert.ok(question.explanation?.length > 0);
    }
  });

  test("lookup by id ignores unknown ids", () => {
    assert.equal(getQuestionById("does-not-exist"), null);
    assert.equal(getQuestionById("beg-001").id, "beg-001");
  });

  test("filtering by category and difficulty narrows the bank", () => {
    const python = getQuestionsByFilter({ category: "python" });
    assert.ok(python.length > 0);
    assert.ok(python.every((question) => question.category === "python"));
  });

  test("random sample never exceeds the bank and never repeats", () => {
    const sample = getRandomSampleQuestions(10);
    assert.equal(sample.length, 10);
    assert.equal(new Set(sample.map((question) => question.id)).size, 10);

    assert.equal(getRandomSampleQuestions(9999).length, QUESTION_BANK.length);
  });
});

describe("scheduled sprint questions", () => {
  test("every scheduled date points at a real question", () => {
    for (const [date, id] of Object.entries(SCHEDULED_QUESTIONS)) {
      assert.ok(
        getQuestionById(id),
        `${date} points at missing question ${id}`,
      );
      assert.equal(getDailyQuestion(date).id, id);
    }
  });

  test("unscheduled dates still resolve deterministically", () => {
    const first = getDailyQuestion("2027-01-01").id;
    const second = getDailyQuestion("2027-01-01").id;
    assert.equal(first, second);
  });
});

describe("getKolkataDateString", () => {
  test("formats as YYYY-MM-DD", () => {
    assert.match(
      getKolkataDateString(new Date("2026-11-30T04:00:00Z")),
      /^\d{4}-\d{2}-\d{2}$/,
    );
  });

  test("rolls over at IST midnight, not UTC midnight", () => {
    // 20:00 UTC on Nov 30 is 01:30 IST on Dec 1
    assert.equal(
      getKolkataDateString(new Date("2026-11-30T20:00:00Z")),
      "2026-12-01",
    );
    // 18:00 UTC on Nov 30 is 23:30 IST on Nov 30
    assert.equal(
      getKolkataDateString(new Date("2026-11-30T18:00:00Z")),
      "2026-11-30",
    );
  });
});
