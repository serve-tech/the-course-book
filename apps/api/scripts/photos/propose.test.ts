import { describe, expect, it } from "vitest";
import { parseSuggestions } from "./propose";

const suggestion = { course: { name: "Pine Valley Golf Club", country: "USA" }, file: "File:Pine Valley 18th.jpg", confidence: "high", reason: "Named as the 18th." };

describe("parseSuggestions", () => {
  it("reads a suggestions file, trimming text and leaving caution out when absent", () => {
    const text = JSON.stringify({ suggestions: [{ ...suggestion, reason: "  Named as the 18th.  " }, { ...suggestion, caution: "Check the hole.", course: { ...suggestion.course, state: "NJ" } }] });
    expect(parseSuggestions(text)).toEqual([
      suggestion,
      { ...suggestion, caution: "Check the hole.", course: { ...suggestion.course, state: "NJ" } },
    ]);
  });

  it.each([
    ["text that is not JSON", "{", "not JSON"],
    ["no suggestions", JSON.stringify({ suggestions: [] }), "suggestions"],
    ["a file title without File:", JSON.stringify({ suggestions: [{ ...suggestion, file: "Pine Valley 18th.jpg" }] }), "suggestions.0.file"],
    ["an unknown confidence", JSON.stringify({ suggestions: [{ ...suggestion, confidence: "certain" }] }), "suggestions.0.confidence"],
    ["a missing reason", JSON.stringify({ suggestions: [{ ...suggestion, reason: " " }] }), "suggestions.0.reason"],
  ])("refuses %s", (_case, text, expected) => {
    expect(() => parseSuggestions(text)).toThrow(expected);
  });
});
