import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { courseSchema } from "@coursebook/domain/catalog/course";
import { MemberRole, ProposalConfidence } from "@coursebook/domain/curation/types";
import { CurationTab } from "./curation";
import { CurationPage, type CurationView } from "./CurationPage";

const photo = {
  url: "https://upload.wikimedia.org/a.jpg",
  thumbUrl: "https://upload.wikimedia.org/a-330.jpg",
  credit: "Benscripps",
  license: "CC BY-SA 3.0",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0",
  sourceUrl: "https://commons.wikimedia.org/wiki/File:ArcadiaBluffs1011.jpg",
};
const course = (id: string, name: string, withPhoto = false) => courseSchema.parse({ id, name, location: "Somewhere, MI, USA", photo: withPhoto ? photo : null });
const candidate = (file: string, sourceUrl: string) => ({
  file,
  thumbUrl: "https://upload.wikimedia.org/thumb.jpg",
  url: "https://upload.wikimedia.org/1280.jpg",
  width: 1936,
  height: 1390,
  credit: "Benscripps",
  license: "CC BY-SA 3.0",
  licenseUrl: null,
  sourceUrl,
  description: "Over the 10th and 11th",
});

function show(view: CurationView) {
  const router = createMemoryRouter([{ path: "/curate", element: <CurationPage view={view} notify={() => undefined} />, action: () => ({ ok: true }) }], {
    initialEntries: ["/curate"],
  });
  return render(<RouterProvider router={router} />);
}

afterEach(cleanup);

describe("CurationPage", () => {
  const courses = [
    { course: course("a", "Arcadia Bluffs", true), note: "3 members" },
    { course: course("b", "Pacific Dunes"), note: "2 members" },
  ];
  const world = { type: "global", scope: "GLOBAL" };

  it("opens on the courses still missing a photo, with progress", () => {
    show({ role: MemberRole.Curator, suggested: 0, tab: CurationTab.Photos, source: null, courses, picking: null });
    expect(screen.getByText("of 2 courses")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Courses from" })).toHaveValue("members");
    expect(screen.getByText("2 members")).toBeInTheDocument();
    const list = () => within(screen.getByRole("list", { name: "Courses" })).getAllByRole("link");
    expect(list().map((link) => link.getAttribute("href"))).toEqual(["/curate?course=b"]);
    fireEvent.click(screen.getByRole("button", { name: "All (2)" }));
    expect(list()).toHaveLength(2);
    const tabs = within(screen.getByRole("navigation", { name: "Curation" })).getAllByRole("link");
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Photos", "Suggested"]);
  });

  it("offers Commons photos for one course and marks its current one", () => {
    show({
      role: MemberRole.Admin,
      suggested: 0,
      tab: CurationTab.Photos,
      source: null,
      courses,
      picking: {
        course: course("a", "Arcadia Bluffs", true),
        query: "Arcadia Bluffs",
        candidates: [candidate("File:ArcadiaBluffs1011.jpg", photo.sourceUrl), candidate("File:ArcadiaBluffs18th.jpg", "https://commons.wikimedia.org/wiki/File:ArcadiaBluffs18th.jpg")],
        searchError: null,
        backToCourse: false,
      },
    });
    expect(screen.getByRole("heading", { level: 2, name: "Arcadia Bluffs" })).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Search Wikimedia Commons" })).toHaveValue("Arcadia Bluffs");
    expect(screen.getByRole("button", { name: "Current photo" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Use this photo" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Remove photo" })).toBeInTheDocument();
    expect(within(screen.getByRole("navigation", { name: "Curation" })).getByRole("link", { name: "Curators" })).toBeInTheDocument();
  });

  it("previews a Commons photo on the course's page, a card and a row before it is picked", () => {
    const pacific = course("b", "Pacific Dunes");
    show({
      role: MemberRole.Curator,
      suggested: 0,
      tab: CurationTab.Photos,
      source: null,
      courses,
      picking: { course: pacific, query: "Pacific Dunes", candidates: [candidate("File:PacificDunes13.jpg", "https://commons.wikimedia.org/wiki/File:PacificDunes13.jpg")], searchError: null, backToCourse: false },
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));

    const dialog = within(screen.getByRole("dialog", { name: "Pacific Dunes" }));
    // The hero and the top-three card show the display-width image; the row shows the thumbnail.
    expect(dialog.getByRole("img", { name: "Preview of Pacific Dunes" })).toHaveAttribute("src", "https://upload.wikimedia.org/1280.jpg");
    const rows = dialog.getAllByRole("listitem");
    expect(rows.map((row) => row.querySelector("img")?.getAttribute("src"))).toEqual(["https://upload.wikimedia.org/1280.jpg", "https://upload.wikimedia.org/thumb.jpg"]);
    expect(rows[0]).toHaveAttribute("data-featured", "true");
    expect(dialog.getByRole("button", { name: "Use this photo" })).toBeEnabled();

    fireEvent.click(dialog.getByRole("button", { name: "Keep looking" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  describe("suggested photos", () => {
    const option = (id: string, file: string, confidence: ProposalConfidence, reason: string, caution: string | null = null, current = false) => ({
      id,
      candidate: { ...candidate("File:" + file, "https://commons.wikimedia.org/wiki/File:" + file), thumbUrl: "https://upload.wikimedia.org/" + id + ".jpg" },
      confidence,
      reason,
      caution,
      current,
    });
    const kiawah = {
      course: course("k", "Kiawah Island: Ocean Course"),
      options: [
        option("k1", "Ocean_18th.jpg", ProposalConfidence.High, "Named as the Ocean Course."),
        option("k2", "Kiawah_clubhouse.jpg", ProposalConfidence.Low, "The clubhouse.", "Shows the clubhouse, not the course."),
      ],
    };
    const troon = {
      course: course("t", "Royal Troon: Old", true),
      options: [
        option("t1", "Troon_8th.jpg", ProposalConfidence.High, "The Postage Stamp.", null, true),
        option("t2", "Troon_1st.jpg", ProposalConfidence.Medium, "The 1st tee."),
      ],
    };
    const arcadia = { course: course("a", "Arcadia Bluffs", true), options: [option("a1", "Arcadia_gate.jpg", ProposalConfidence.Low, "The gate.")] };
    const cards = () => within(screen.getByRole("list", { name: "Courses with suggested photos" })).getAllByRole("listitem");
    const names = () => cards().map((card) => within(card).getByRole("heading", { level: 2 }).textContent);

    it("shows one card per course, opening on those that need a choice", () => {
      show({ role: MemberRole.Curator, suggested: 1, tab: CurationTab.Suggested, courses: [kiawah, troon, arcadia] });

      expect(screen.getByRole("link", { name: "Suggested (1)" })).toHaveAttribute("aria-current", "page");
      expect(screen.getByRole("button", { name: "Needs a choice (1)" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole("button", { name: "Chosen (2)" })).toBeInTheDocument();
      expect(names()).toEqual(["Kiawah Island: Ocean Course"]);

      const [card] = cards().map((entry) => within(entry));
      if (!card) throw new Error("no card");
      // The surest photo shows first, with its reason; the course's other photo waits in the switcher.
      expect(card.getByText("Strong match")).toBeInTheDocument();
      expect(card.getByText("Named as the Ocean Course.", { exact: false })).toBeInTheDocument();
      expect(card.queryByText(/^Check:/)).not.toBeInTheDocument();
      const switcher = within(card.getByRole("group", { name: "Photos for Kiawah Island: Ocean Course" }));
      expect(switcher.getByRole("button", { name: "Photo 1 of 2" })).toHaveAttribute("aria-pressed", "true");
      for (const name of ["Preview", "Use this photo", "Dismiss"]) expect(card.getByRole("button", { name })).toBeEnabled();

      fireEvent.click(switcher.getByRole("button", { name: "Photo 2 of 2" }));
      expect(card.getByText("Weak photo")).toBeInTheDocument();
      expect(card.getByText("Check: Shows the clubhouse, not the course.")).toBeInTheDocument();
      expect(card.queryByText("Named as the Ocean Course.", { exact: false })).not.toBeInTheDocument();
    });

    it("shows the photo in use under Chosen, and offers the others to switch to", () => {
      show({ role: MemberRole.Curator, suggested: 1, tab: CurationTab.Suggested, courses: [kiawah, troon, arcadia] });
      fireEvent.click(screen.getByRole("button", { name: "Chosen (2)" }));
      expect(names()).toEqual(["Royal Troon: Old", "Arcadia Bluffs"]);

      const [troonCard, arcadiaCard] = cards().map((entry) => within(entry));
      if (!troonCard || !arcadiaCard) throw new Error("no cards");
      // The photo in use shows first and cannot be used again or dismissed.
      expect(troonCard.getByText("The Postage Stamp.", { exact: false })).toBeInTheDocument();
      expect(troonCard.getByRole("button", { name: "In use" })).toBeDisabled();
      expect(troonCard.queryByRole("button", { name: "Dismiss" })).not.toBeInTheDocument();
      expect(troonCard.getByRole("button", { name: "Photo 1 of 2, in use" })).toHaveAttribute("aria-pressed", "true");

      fireEvent.click(troonCard.getByRole("button", { name: "Photo 2 of 2" }));
      expect(troonCard.getByText("Right club")).toBeInTheDocument();
      expect(troonCard.getByRole("button", { name: "Use this photo" })).toBeEnabled();
      expect(troonCard.getByRole("button", { name: "Dismiss" })).toBeEnabled();

      // A photo picked by hand is not one of the options: say what using one of them does.
      expect(arcadiaCard.getByText("This course's photo now was picked by hand; using this one replaces it.")).toBeInTheDocument();
      expect(arcadiaCard.queryByRole("group")).not.toBeInTheDocument();
      expect(arcadiaCard.getByRole("link", { name: "Search Commons for more" })).toHaveAttribute("href", "/curate?course=a");
    });

    it("finds a course by name under any filter", () => {
      show({ role: MemberRole.Curator, suggested: 1, tab: CurationTab.Suggested, courses: [kiawah, troon, arcadia] });
      fireEvent.click(screen.getByRole("button", { name: "All (3)" }));
      expect(names()).toHaveLength(3);
      fireEvent.change(screen.getByRole("searchbox", { name: "Find a course" }), { target: { value: "troon" } });
      expect(names()).toEqual(["Royal Troon: Old"]);
      fireEvent.change(screen.getByRole("searchbox", { name: "Find a course" }), { target: { value: "zzz" } });
      expect(screen.getByText("No course here matches “zzz”.")).toBeInTheDocument();
    });

    it("previews a photo and turns between the course's photos inside the preview", () => {
      show({ role: MemberRole.Curator, suggested: 1, tab: CurationTab.Suggested, courses: [kiawah] });
      const [card] = cards().map((entry) => within(entry));
      if (!card) throw new Error("no card");
      fireEvent.click(card.getByRole("button", { name: "Preview" }));
      const dialog = within(screen.getByRole("dialog", { name: "Kiawah Island: Ocean Course" }));
      const hero = () => dialog.getByRole("img", { name: "Preview of Kiawah Island: Ocean Course" });
      expect(hero()).toHaveAttribute("src", "https://upload.wikimedia.org/1280.jpg");

      fireEvent.click(dialog.getByRole("button", { name: "Photo 2 of 2" }));
      expect(dialog.getByRole("button", { name: "Photo 2 of 2" })).toHaveAttribute("aria-pressed", "true");
      expect(dialog.getByRole("button", { name: "Use this photo" })).toBeEnabled();
      fireEvent.click(dialog.getByRole("button", { name: "Keep looking" }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      // The card stays on the photo turned to in the preview.
      expect(card.getByText("Weak photo")).toBeInTheDocument();
    });

    it("says so when no suggestions are waiting, and points to Photos", () => {
      show({ role: MemberRole.Curator, suggested: 0, tab: CurationTab.Suggested, courses: [] });
      expect(screen.getByText("No suggested photos are waiting.", { exact: false })).toBeInTheDocument();
      expect(screen.queryByRole("list", { name: "Courses with suggested photos" })).not.toBeInTheDocument();
    });
  });

  it("works through a published list and keeps it on the way to a course and back", () => {
    const pine = course("p", "Pine Valley Golf Club");
    const listed = [
      { course: pine, note: "#1" },
      { course: course("c", "Cypress Point Club", true), note: "#2" },
    ];
    show({ role: MemberRole.Curator, suggested: 0, tab: CurationTab.Photos, source: world, courses: listed, picking: null });
    expect(screen.getByRole("combobox", { name: "Courses from" })).toHaveValue("world");
    expect(screen.getByText("World Top 100", { selector: "p" })).toBeInTheDocument();
    const link = within(screen.getByRole("list", { name: "Courses" })).getByRole("link");
    expect(link).toHaveAttribute("href", "/curate?course=p&from=world");
    expect(link).toHaveTextContent("#1");

    cleanup();
    show({
      role: MemberRole.Curator,
      suggested: 0,
      tab: CurationTab.Photos,
      source: world,
      courses: listed,
      picking: { course: pine, query: "Pine Valley Golf Club", candidates: [], searchError: null, backToCourse: false },
    });
    expect(screen.getByRole("link", { name: "← World Top 100" })).toHaveAttribute("href", "/curate?from=world");
  });

  it("keeps the course on screen when Commons is down", () => {
    show({
      role: MemberRole.Curator,
      suggested: 0,
      tab: CurationTab.Photos,
      source: null,
      courses,
      picking: { course: course("b", "Pacific Dunes"), query: "Pacific Dunes", candidates: [], searchError: "Wikimedia Commons isn't answering right now.", backToCourse: false },
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Wikimedia Commons isn't answering right now.");
    expect(screen.queryByRole("button", { name: "Remove photo" })).not.toBeInTheDocument();
  });

  it("lets an admin make members curators, and leaves admins alone", () => {
    show({
      role: MemberRole.Admin,
      suggested: 0,
      tab: CurationTab.Curators,
      members: [
        { member: { username: "josh", displayName: "Josh" }, role: MemberRole.Admin },
        { member: { username: "cora", displayName: "Cora" }, role: MemberRole.Curator },
        { member: { username: "max", displayName: "Max" }, role: MemberRole.Member },
      ],
    });
    const rows = within(screen.getByRole("list", { name: "Members" })).getAllByRole("listitem");
    expect(rows.map((row) => within(row).queryByRole("button")?.textContent ?? row.textContent)).toEqual([
      expect.stringContaining("Admin"),
      "Remove curator",
      "Make curator",
    ]);
  });
});
