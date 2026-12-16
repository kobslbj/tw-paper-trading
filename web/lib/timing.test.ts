import { describe, expect, it } from "vitest";
import { wasRecordedLate } from "./timing";
import type { IsoDate } from "./types";

const days = (...list: string[]) => list as IsoDate[];
const decision = (asOf: string, recordedAt: string) => ({
  asOf: asOf as IsoDate,
  recordedAt,
});

describe("wasRecordedLate", () => {
  const week = days("2026-12-11", "2026-12-14", "2026-12-15");

  it("accepts a decision written the same evening", () => {
    expect(
      wasRecordedLate(
        decision("2026-12-14", "2026-12-14T17:31:00+08:00"),
        week,
      ),
    ).toBe(false);
  });

  it("accepts one written the next morning, before the close", () => {
    expect(
      wasRecordedLate(
        decision("2026-12-14", "2026-12-15T13:29:59+08:00"),
        week,
      ),
    ).toBe(false);
  });

  it("rejects one written after the next close", () => {
    expect(
      wasRecordedLate(
        decision("2026-12-14", "2026-12-15T14:54:17+08:00"),
        week,
      ),
    ).toBe(true);
  });

  it("measures against the next trading day, not the next calendar day", () => {
    // Friday's decision written on Sunday is still ahead of Monday's close.
    expect(
      wasRecordedLate(
        decision("2026-12-11", "2026-12-13T20:00:00+08:00"),
        week,
      ),
    ).toBe(false);
  });

  it("assumes the next weekday until the next price row exists", () => {
    expect(
      wasRecordedLate(
        decision("2026-12-15", "2026-12-16T12:29:26+08:00"),
        week,
      ),
    ).toBe(false);
    expect(
      wasRecordedLate(
        decision("2026-12-15", "2026-12-16T13:30:00+08:00"),
        week,
      ),
    ).toBe(true);
  });

  it("reads times written in another time zone", () => {
    expect(
      wasRecordedLate(decision("2026-12-14", "2026-12-15T06:54:17Z"), week),
    ).toBe(true);
  });
});
