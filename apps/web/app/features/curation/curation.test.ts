import { courseSchema, type CoursePhoto } from "@coursebook/domain/catalog/course";
import { ProposalConfidence } from "@coursebook/domain/curation/types";
import { describe, expect, it } from "vitest";
import {
  commonsQuery,
  confidenceLabel,
  curatePath,
  curationList,
  CurationFilter,
  filterCourses,
  membersNote,
  openingFilter,
  photoProgress,
  pickerReturn,
  previewCourse,
  suggestedTabLabel,
} from "./curation";

const photo: CoursePhoto = { url: "https://x/a.jpg", thumbUrl: "https://x/a-330.jpg", credit: "Ana", license: "CC BY 2.0", licenseUrl: null, sourceUrl: "https://x" };
const entry = (id: string, withPhoto: boolean, members = 1) => ({ course: courseSchema.parse({ id, name: id, location: "", photo: withPhoto ? photo : null }), members });

describe("filterCourses", () => {
  const courses = [entry("a", false, 3), entry("b", true, 2), entry("c", false, 1)];

  it.each([
    { filter: CurationFilter.Missing, ids: ["a", "c"] },
    { filter: CurationFilter.All, ids: ["a", "b", "c"] },
  ])("$filter keeps $ids in order", ({ filter, ids }) => {
    expect(filterCourses(courses, filter).map((item) => item.course.id)).toEqual(ids);
  });

  it("counts photos", () => {
    expect(photoProgress(courses)).toEqual({ withPhoto: 1, total: 3 });
  });
});

describe("openingFilter", () => {
  it.each([
    { name: "some courses lack a photo", courses: [entry("a", true), entry("b", false)], filter: CurationFilter.Missing },
    { name: "every course has one", courses: [entry("a", true)], filter: CurationFilter.All },
    { name: "there are no courses", courses: [], filter: CurationFilter.All },
  ])("opens on $filter when $name", ({ courses, filter }) => {
    expect(openingFilter(courses)).toBe(filter);
  });
});

describe("commonsQuery", () => {
  it.each([
    ["Oakland Hills Country Club: South", "Oakland Hills Country Club"],
    ["Ballybunion Golf Club (Old)", "Ballybunion Golf Club"],
    ["Royal Melbourne Golf Club (West)", "Royal Melbourne Golf Club"],
    ["Pacific Dunes", "Pacific Dunes"],
    ["  Whistling  Straits: Straits ", "Whistling Straits"],
  ])("searches %s as %s", (name, query) => {
    expect(commonsQuery(name)).toBe(query);
  });
});

describe("curationList", () => {
  it.each([
    { slug: "world", list: { type: "global", scope: "GLOBAL" } },
    { slug: "usa-public", list: { type: "usa_public", scope: "USA_PUBLIC" } },
    { slug: "international", list: { type: "world", scope: "WORLD" } },
    { slug: "state-mi", list: null },
    { slug: "nonsense", list: null },
    { slug: null, list: null },
  ])("reads $slug as $list", ({ slug, list }) => {
    expect(curationList(slug)).toEqual(list);
  });
});

describe("curatePath", () => {
  const usa = { type: "usa", scope: "USA" };
  it.each([
    { args: {}, path: "/curate" },
    { args: { list: usa }, path: "/curate?from=usa" },
    { args: { courseId: "c1" }, path: "/curate?course=c1" },
    { args: { list: usa, courseId: "c1" }, path: "/curate?course=c1&from=usa" },
    { args: { courseId: "c1", backToCourse: true }, path: "/curate?course=c1&back=course" },
    { args: { backToCourse: true }, path: "/curate" },
  ])("builds $path", ({ args, path }) => {
    expect(curatePath(args)).toBe(path);
  });
});

describe("membersNote", () => {
  it.each([
    [1, "1 member"],
    [3, "3 members"],
  ])("%i reads %s", (members, note) => {
    expect(membersNote(members)).toBe(note);
  });
});

describe("pickerReturn", () => {
  const pine = courseSchema.parse({ id: "pine", name: "Pine Valley Golf Club", location: "" });
  it.each([
    { name: "a course page", source: null, back: true, expected: { path: "/courses/pine", label: "Pine Valley Golf Club" } },
    { name: "members' rankings", source: null, back: false, expected: { path: "/curate", label: "Members' rankings" } },
    { name: "the World list", source: { type: "global", scope: "GLOBAL" }, back: false, expected: { path: "/curate?from=world", label: "World Top 100" } },
  ])("goes back to $name", ({ source, back, expected }) => {
    expect(pickerReturn(pine, source, back)).toEqual(expected);
  });
});

describe("previewCourse", () => {
  const candidate = {
    file: "File:New.jpg",
    thumbUrl: "https://x/new-330.jpg",
    url: "https://x/new-1280.jpg",
    width: 2000,
    height: 1333,
    credit: "Ben",
    license: "CC0",
    licenseUrl: null,
    sourceUrl: "https://x/new",
    description: "The 4th",
  };

  it.each([
    { name: "a course without a photo", withPhoto: false },
    { name: "a course that has one, in its place", withPhoto: true },
  ])("gives $name the candidate as its photo without changing the course", ({ withPhoto }) => {
    const { course } = entry("a", withPhoto);
    const before = structuredClone(course);
    expect(previewCourse(course, candidate)).toEqual({
      ...course,
      photo: { url: "https://x/new-1280.jpg", thumbUrl: "https://x/new-330.jpg", credit: "Ben", license: "CC0", licenseUrl: null, sourceUrl: "https://x/new" },
    });
    expect(course).toEqual(before);
  });
});

describe("suggestion labels", () => {
  it.each([
    [ProposalConfidence.High, "Strong match"],
    [ProposalConfidence.Medium, "Right club"],
    [ProposalConfidence.Low, "Weak photo"],
  ])("names %s confidence %s", (confidence, label) => {
    expect(confidenceLabel(confidence)).toBe(label);
  });

  it.each([
    [0, "Suggested"],
    [1, "Suggested (1)"],
    [14, "Suggested (14)"],
  ])("labels the tab for %i waiting as %s", (waiting, label) => {
    expect(suggestedTabLabel(waiting)).toBe(label);
  });
});
