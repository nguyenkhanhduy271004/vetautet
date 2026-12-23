import { describe, expect, it } from "vitest";
import { MESSAGES } from "./messages";
import { translate } from "./translate";

function leaves(node: unknown, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (typeof value === "string") out[prefix + key] = value;
    else Object.assign(out, leaves(value, `${prefix}${key}.`));
  }
  return out;
}

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("messages", () => {
  const vi = leaves(MESSAGES.vi);
  const en = leaves(MESSAGES.en);

  it("vi and en have exactly the same keys", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(vi).sort());
  });

  it("vi and en use the same {placeholders} for every key", () => {
    const mismatched = Object.keys(vi).filter(
      (key) => placeholders(vi[key]).join() !== placeholders(en[key] ?? "").join(),
    );
    expect(mismatched).toEqual([]);
  });

  it("has no key that is empty in both languages", () => {
    // One side may be legitimately empty (e.g. a "…Prefix" fragment when word order differs),
    // but a key empty everywhere renders nothing at all.
    const empty = Object.keys(vi).filter((key) => !vi[key].trim() && !(en[key] ?? "").trim());
    expect(empty).toEqual([]);
  });
});

describe("translate", () => {
  it("fills params and leaves unknown placeholders alone", () => {
    const messages = { a: { b: "Xin chào {name}, {missing}" } } as never;
    expect(translate(messages, "a.b" as never, { name: "An" })).toBe("Xin chào An, {missing}");
  });

  it("falls back to the key when it does not exist", () => {
    expect(translate(MESSAGES.vi, "nope.nothing" as never)).toBe("nope.nothing");
  });
});
