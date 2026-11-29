import { describe, expect, it } from "vitest";
import { formatPlate, looksLikePlate, plateKey } from "./plates";
import { matchesRest, parseSearch, searchTokensFor } from "./search";

describe("plateKey / formatPlate", () => {
  it.each([
    ["UEK 123A", "UEK123A"],
    ["uek-123a", "UEK123A"],
    [" ueK 123 a ", "UEK123A"],
    ["UG 1234M", "UG1234M"],
  ])("%s → %s", (input, key) => {
    expect(plateKey(input)).toBe(key);
  });

  it.each(["", "AB", "12345", "ABCDEF", "UEK123A99999"])("rejects %s", (input) => {
    expect(plateKey(input)).toBeNull();
  });

  it("formats for display", () => {
    expect(formatPlate("uek123a")).toBe("UEK 123A");
    expect(formatPlate("UG1234M")).toBe("UG 1234M");
    expect(formatPlate("X9Y8")).toBe("X9Y8");
  });

  it("guesses when a search looks like a plate", () => {
    expect(looksLikePlate("UEK 12")).toBe(true);
    expect(looksLikePlate("moses")).toBe(false);
    expect(looksLikePlate("0772")).toBe(false);
  });
});

describe("search tokens", () => {
  const tokens = searchTokensFor("Moses Kasule", ["0772 123 456", null]);

  it("indexes name word prefixes", () => {
    expect(tokens).toEqual(expect.arrayContaining(["mo", "mos", "moses", "ka", "kasule"]));
    expect(tokens).not.toContain("m");
  });

  it("indexes phone prefixes in local and international format", () => {
    expect(tokens).toEqual(
      expect.arrayContaining(["0772", "0772123", "0772123456", "256772123456"]),
    );
  });

  it("parses what staff type into a query token", () => {
    expect(parseSearch("Moses Kas")).toEqual({ kind: "name", token: "moses", rest: ["kas"] });
    expect(parseSearch("0772 12")).toEqual({ kind: "phone", token: "077212" });
    expect(parseSearch("+256 772 123")).toEqual({ kind: "phone", token: "0772123" });
    expect(parseSearch("m")).toEqual({ kind: "empty" });
    expect(parseSearch("   ")).toEqual({ kind: "empty" });
  });

  it("every parsed token is one we indexed", () => {
    for (const typed of ["mos", "kasule", "0772", "0772 123 456", "+256772123"]) {
      const q = parseSearch(typed);
      expect(q.kind).not.toBe("empty");
      if (q.kind !== "empty") expect(tokens).toContain(q.token);
    }
  });

  it("filters on the extra words", () => {
    expect(matchesRest("Moses Kasule", ["kas"])).toBe(true);
    expect(matchesRest("Moses Kato", ["kas"])).toBe(false);
  });
});
