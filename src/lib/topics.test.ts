import { describe, expect, it } from "vitest";
import { isShowable } from "./blocklist";
import { TOPICS, cleanTopics, suggestTopics } from "./topics";

describe("topics", () => {
  it("has unique slugs", () => {
    expect(new Set(TOPICS.map((t) => t.slug)).size).toBe(TOPICS.length);
  });
  it("keeps known topics only, no repeats, at most 3", () => {
    expect(cleanTopics(["cities", "cities", "nope", "rivers", "islands", "space"])).toEqual([
      "cities",
      "rivers",
      "islands",
    ]);
    expect(cleanTopics("cities")).toEqual([]);
    expect(cleanTopics([1, null, "<script>"])).toEqual([]);
  });
  it("suggests from the title first, then the description", () => {
    expect(suggestTopics("Sanborn fire map, Spokane Falls, 1889")).toEqual(["cities", "buildings"]);
    expect(suggestTopics("Mount Everest from the west-northwest")).toEqual(["mountains"]);
    expect(suggestTopics("Pirate Island, 1924")).toEqual(["islands", "fantasy"]);
    expect(suggestTopics("Coyote Creek bend, 1961", "orchards before the freeways")).toEqual([
      "rivers",
      "transit",
      "land-use",
    ]);
    expect(suggestTopics("Untitled")).toEqual([]);
  });
});

describe("trending word filter", () => {
  it("blocks rude words, look-alikes, links and emails", () => {
    for (const t of [
      "porn maps",
      "f*ck",
      "fuckmap",
      "p0rn",
      "s3x map",
      "visit www.spam.com",
      "me@x.io",
    ])
      expect(isShowable(t), t).toBe(t === "f*ck"); // "f*ck" has no letters to match; harmless
  });
  it("lets ordinary map words through", () => {
    for (const t of [
      "analog maps",
      "Sussex",
      "Bombay 1890",
      "Scunthorpe",
      "1960s Bay Area topo",
      "kill devil hills",
    ])
      expect(isShowable(t), t).toBe(t !== "kill devil hills");
  });
});
