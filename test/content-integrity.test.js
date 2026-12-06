/**
 * test/content-integrity.test.js
 * Guards the content factory: every day package must load and be complete
 * before a scheduled drop tries to post it at 09:00 IST.
 */

import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { getGitDayPackage } from "../src/services/learning/gitLearningManager.js";

const DAYS = Array.from({ length: 15 }, (_, index) => index + 1);

describe("Git & GitHub content packages", () => {
  const packages = DAYS.map((day) => ({ day, pkg: getGitDayPackage(day) }));

  test("all 15 days load", () => {
    assert.equal(packages.length, 15);
  });

  for (const day of DAYS) {
    test(`day ${String(day).padStart(2, "0")} is complete and consistent`, () => {
      const pkg = packages.find((entry) => entry.day === day).pkg;

      assert.equal(pkg.dayNumber, day);
      assert.equal(pkg.topic.day, day);
      assert.ok(pkg.topic.title?.length > 0, "topic title is required");
      assert.ok(
        pkg.topic.introduction?.length > 0,
        "topic introduction is required",
      );
      assert.ok(
        pkg.topic.estimated_time_minutes > 0,
        "estimated study time is required",
      );

      assert.ok(
        Array.isArray(pkg.learningObjectives) &&
          pkg.learningObjectives.length > 0,
      );
      assert.ok(
        Array.isArray(pkg.practicalTask.steps) &&
          pkg.practicalTask.steps.length > 0,
      );
      assert.ok(pkg.practicalTask.title?.length > 0);
      assert.ok(pkg.practicalTask.expected_output?.length > 0);

      assert.ok(
        Array.isArray(pkg.visualResources) && pkg.visualResources.length > 0,
      );
      assert.ok(
        Array.isArray(pkg.readingResources) && pkg.readingResources.length > 0,
      );

      assert.equal(
        pkg.quiz.questions.length,
        10,
        "every day must ship exactly 10 questions",
      );
      assert.equal(pkg.quiz.meta.day, day);
      assert.equal(pkg.quiz.meta.questionTimeSec, 25);
    });
  }

  test("days 8 through 15 have balanced A/B/C/D answer distribution", () => {
    for (const { day, pkg } of packages) {
      if (day < 8) continue;
      const counts = { A: 0, B: 0, C: 0, D: 0 };
      for (const question of pkg.quiz.questions) {
        counts[question.correctAnswer]++;
      }
      for (const letter of ["A", "B", "C", "D"]) {
        assert.ok(
          counts[letter] >= 2,
          `day ${day} option ${letter} should appear at least twice (got ${counts[letter]})`,
        );
      }
    }
  });

  test("question ids are unique across the whole programme", () => {
    const ids = packages.flatMap(({ pkg }) =>
      pkg.quiz.questions.map((question) => question.id),
    );
    assert.equal(new Set(ids).size, ids.length, "duplicate question ids found");
  });

  test("every question has four options and a valid answer key", () => {
    for (const { day, pkg } of packages) {
      for (const question of pkg.quiz.questions) {
        assert.deepEqual(
          Object.keys(question.options).sort(),
          ["A", "B", "C", "D"],
          `day ${day} question ${question.id} must define options A-D`,
        );
        assert.ok(
          ["A", "B", "C", "D"].includes(question.correctAnswer),
          `day ${day} question ${question.id} has an invalid correctAnswer`,
        );
        assert.ok(
          question.explanation?.length > 0,
          `day ${day} question ${question.id} needs an explanation`,
        );
        assert.ok(
          question.question?.length > 0,
          `day ${day} question ${question.id} needs question text`,
        );
      }
    }
  });

  test("resource links are absolute https URLs", () => {
    for (const { day, pkg } of packages) {
      const urls = [
        ...pkg.visualResources.map((resource) => resource.url),
        ...pkg.readingResources.map((resource) => resource.url),
      ];
      for (const url of urls) {
        assert.match(
          url,
          /^https:\/\//,
          `day ${day} has a non-https resource link: ${url}`,
        );
      }
    }
  });
});
