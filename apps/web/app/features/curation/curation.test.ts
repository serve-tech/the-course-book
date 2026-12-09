import { courseSchema, type CoursePhoto } from "@coursebook/domain/catalog/course";
import { ProposalConfidence, type PhotoOption } from "@coursebook/domain/curation/types";
import { describe, expect, it } from "vitest";
import {
  commonsQuery,
  confidenceLabel,
  curatePath,
  curationList,
  CurationFilter,
  filterCourses,
  filterOptionCourses,
  hasOtherPhoto,
  membersNote,
  openingFilter,
  openingOptionsFilter,
  optionBadge,
  optionCounts,
  OptionsFilter,
  photoProgress,
  pickerReturn,
  previewCourse,
  shownOption,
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

describe("a course's photo options", () => {
  const option = (id: string, confidence: ProposalConfidence, current = false): PhotoOption => ({
    id,
    candidate: { file: "File:" + id + ".jpg", thumbUrl: "https://x/t.jpg", url: "https://x/u.jpg", width: 2000, height: 1333, credit: "Ana", license: "CC BY 2.0", licenseUrl: null, sourceUrl: "https://x/" + id, description: "" },
    confidence,
    reason: "Named as this course.",
    caution: null,
    current,
  });
  const withOptions = (id: string, name: string, withPhoto: boolean, options: PhotoOption[]) => ({
    course: courseSchema.parse({ id, name, location: "Ayrshire, Scotland", photo: withPhoto ? photo : null }),
    options,
  });
  const waiting = withOptions("w", "Kiawah Island", false, [option("w1", ProposalConfidence.High), option("w2", ProposalConfidence.Low)]);
  const chosen = withOptions("c", "Royal Troon", true, [option("c1", ProposalConfidence.High), option("c2", ProposalConfidence.Medium, true)]);
  const byHand = withOptions("h", "Arcadia Bluffs", true, [option("h1", ProposalConfidence.Low)]);
  const all = [waiting, chosen, byHand];
  const ids = (filter: OptionsFilter, kept: string[] = [], find = "") => filterOptionCourses(all, filter, new Set(kept), find).map((item) => item.course.id);

  it("counts the courses that need a choice and those with a photo", () => {
    expect(optionCounts(all)).toEqual({ undecided: 1, chosen: 2 });
    expect(optionCounts([])).toEqual({ undecided: 0, chosen: 0 });
  });

  it.each([
    { name: "a course still needs a choice", courses: all, filter: OptionsFilter.Undecided },
    { name: "every course has a photo", courses: [chosen, byHand], filter: OptionsFilter.All },
    { name: "there are none", courses: [], filter: OptionsFilter.All },
  ])("opens on $filter when $name", ({ courses, filter }) => {
    expect(openingOptionsFilter(courses)).toBe(filter);
  });

  it.each([
    { filter: OptionsFilter.Undecided, expected: ["w"] },
    { filter: OptionsFilter.Chosen, expected: ["c", "h"] },
    { filter: OptionsFilter.All, expected: ["w", "c", "h"] },
  ])("$filter shows $expected in the order given", ({ filter, expected }) => {
    expect(ids(filter)).toEqual(expected);
  });

  it("keeps a course decided during this look where it was, whatever the filter", () => {
    expect(ids(OptionsFilter.Undecided, ["c"])).toEqual(["w", "c"]);
    expect(ids(OptionsFilter.Chosen, ["w"])).toEqual(["w", "c", "h"]);
  });

  it("finds courses by name or place, ignoring case and outer spaces, kept or not", () => {
    expect(ids(OptionsFilter.All, [], "  TROON ")).toEqual(["c"]);
    expect(ids(OptionsFilter.All, [], "ayrshire")).toEqual(["w", "c", "h"]);
    expect(ids(OptionsFilter.Undecided, ["c"], "kiawah")).toEqual(["w"]);
    expect(ids(OptionsFilter.All, [], "zzz")).toEqual([]);
  });

  it("shows the option turned to, else the one in use, else the surest", () => {
    expect(shownOption(chosen.options, "c1")?.id).toBe("c1");
    expect(shownOption(chosen.options, null)?.id).toBe("c2");
    expect(shownOption(chosen.options, "gone")?.id).toBe("c2");
    expect(shownOption(waiting.options, null)?.id).toBe("w1");
    expect(shownOption([], null)).toBeNull();
  });

  it("badges the option in use, and the others by how sure the finder is", () => {
    expect(optionBadge(option("x", ProposalConfidence.Low, true))).toBe("In use");
    expect(optionBadge(option("x", ProposalConfidence.Medium))).toBe("Right club");
  });

  it("tells a photo picked by hand from one of the options", () => {
    expect([waiting, chosen, byHand].map(hasOtherPhoto)).toEqual([false, false, true]);
  });
});
