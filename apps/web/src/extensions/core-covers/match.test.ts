import { describe, expect, it } from "vitest";
import { bestMatch, buildIndex, normalize } from "./match";

const tree = [
  "Named_Titles/Thin Ice Rescue, The (World) (Aftermarket) (Unl).png",
  "Named_Titles/Deadeus (World) (v1.1.0) (Aftermarket) (Unl).png",
  "Named_Titles/Deadeus (World) (v1.3.8) (Aftermarket) (Unl).png",
  "Named_Snaps/Deadeus (World) (v1.3.8) (Aftermarket) (Unl).png",
  "Named_Boxarts/Deadeus (World) (Aftermarket) (Unl).png",
  "Named_Snaps/Goodboy Galaxy (World) (Ja) (Demo) (Aftermarket) (Unl).png",
  "Named_Snaps/Goodboy Galaxy (World) (En) (Demo) (Aftermarket) (Unl).png",
  "Named_Logos/Hermano (World).png",
  "README.md",
];

describe("cover matching", () => {
  const index = buildIndex(tree);

  it("normalizes articles, tags and punctuation", () => {
    expect(normalize("Thin Ice Rescue, The (World)")).toBe(normalize("The Thin Ice Rescue"));
    expect(normalize("Goodboy Galaxy DEMO")).toBe("goodboygalaxy");
  });

  it("prefers box art, then title screens, and picks English", () => {
    expect(bestMatch(index, "Deadeus")).toBe("Named_Boxarts/Deadeus (World) (Aftermarket) (Unl).png");
    expect(bestMatch(index, "Thin Ice Rescue")).toBe("Named_Titles/Thin Ice Rescue, The (World) (Aftermarket) (Unl).png");
    expect(bestMatch(index, "Goodboy Galaxy DEMO")).toContain("(En) (Demo)");
  });

  it("ignores kinds it does not use and unknown titles", () => {
    expect(bestMatch(index, "Hermano")).toBeUndefined();
    expect(bestMatch(index, "Nope")).toBeUndefined();
  });
});
