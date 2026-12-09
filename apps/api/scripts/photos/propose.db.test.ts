import { ProposalConfidence, ProposalStatus } from "@coursebook/domain/curation/types";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { coursePhotoProposals, coursePhotos, courses } from "../../src/db/schema";
import type { CommonsPhoto } from "../../src/domain/commons";
import type { CommonsClient } from "../../src/services/commons";
import { resetMemberData, testDatabase } from "../../src/test/db";
import { proposePhotos, SuggestionOutcome, type Suggestion } from "./propose";

const { db, pool } = testDatabase();

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await resetMemberData(db);
});

const photo: CommonsPhoto = {
  file: "File:Pine Valley 18th.jpg",
  url: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Pine_Valley_18th.jpg/1280px-Pine_Valley_18th.jpg",
  thumbUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Pine_Valley_18th.jpg/330px-Pine_Valley_18th.jpg",
  width: 2000,
  height: 1333,
  credit: "Ana",
  license: "CC BY-SA 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
  sourceUrl: "https://commons.wikimedia.org/wiki/File:Pine_Valley_18th.jpg",
  description: "The 18th green at Pine Valley",
};

const commons: CommonsClient = {
  search: () => Promise.resolve([]),
  file: (title) => Promise.resolve(title === photo.file ? photo : null),
};

async function pineValley() {
  const [course] = await db.select({ id: courses.id, name: courses.name, country: courses.country }).from(courses).where(eq(courses.stableId, "usa1"));
  if (!course) throw new Error("missing usa1");
  return course;
}

describe("proposePhotos", () => {
  it("stores a suggestion with Commons' details, pending, and sets no photo", async () => {
    const course = await pineValley();
    const suggestion: Suggestion = { course: { name: course.name, country: course.country }, file: photo.file, confidence: ProposalConfidence.High, reason: "Named as the 18th.", caution: "Check the hole." };

    await expect(proposePhotos(db, commons, [suggestion])).resolves.toEqual([{ course: course.name, file: photo.file, outcome: SuggestionOutcome.Added }]);

    const rows = await db.select().from(coursePhotoProposals);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      courseId: course.id,
      commonsFile: photo.file,
      url: photo.url,
      thumbUrl: photo.thumbUrl,
      credit: "Ana",
      license: "CC BY-SA 4.0",
      confidence: ProposalConfidence.High,
      reason: "Named as the 18th.",
      caution: "Check the hole.",
      status: ProposalStatus.Pending,
      decidedBy: null,
    });
    await expect(db.select().from(coursePhotos).where(eq(coursePhotos.courseId, course.id))).resolves.toEqual([]);
  });

  it("adds nothing when the same file is suggested for the course again", async () => {
    const course = await pineValley();
    const suggestion: Suggestion = { course: { name: course.name, country: course.country }, file: photo.file, confidence: ProposalConfidence.High, reason: "Named as the 18th." };
    await proposePhotos(db, commons, [suggestion]);
    await db.update(coursePhotoProposals).set({ status: ProposalStatus.Dismissed });

    const results = await proposePhotos(db, commons, [{ ...suggestion, reason: "Second look." }]);

    expect(results.map((result) => result.outcome)).toEqual([SuggestionOutcome.AlreadySuggested]);
    const rows = await db.select({ status: coursePhotoProposals.status, reason: coursePhotoProposals.reason }).from(coursePhotoProposals);
    expect(rows).toEqual([{ status: ProposalStatus.Dismissed, reason: "Named as the 18th." }]);
  });

  it("skips an unknown course and an unusable file, and carries on", async () => {
    const course = await pineValley();
    const base = { confidence: ProposalConfidence.Medium, reason: "Looks right." };
    const results = await proposePhotos(db, commons, [
      { ...base, course: { name: "No Such Club", country: "USA" }, file: photo.file },
      { ...base, course: { name: course.name, country: "Ireland" }, file: photo.file },
      { ...base, course: { name: course.name, country: course.country }, file: "File:Gone.jpg" },
      { ...base, course: { name: course.name, country: course.country }, file: photo.file },
    ]);
    expect(results.map((result) => result.outcome)).toEqual([
      SuggestionOutcome.CourseNotFound,
      SuggestionOutcome.CourseNotFound,
      SuggestionOutcome.PhotoNotUsable,
      SuggestionOutcome.Added,
    ]);
  });

  it("asks for the state when two courses share a name and country", async () => {
    const course = await pineValley();
    await db.insert(courses).values({ name: course.name, nameKey: "pine valley twin", country: course.country, state: "ZZ", isCustom: true });
    const suggestion = { file: photo.file, confidence: ProposalConfidence.High, reason: "Named as the 18th." };

    const [ambiguous] = await proposePhotos(db, commons, [{ ...suggestion, course: { name: course.name, country: course.country } }]);
    expect(ambiguous?.outcome).toBe(SuggestionOutcome.CourseAmbiguous);

    const [added] = await proposePhotos(db, commons, [{ ...suggestion, course: { name: course.name, country: course.country, state: "ZZ" } }]);
    expect(added?.outcome).toBe(SuggestionOutcome.Added);
  });
});
