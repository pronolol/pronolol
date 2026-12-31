import { describe, it, expect } from "vitest"
import type { Match } from "@/api/generated/models"
import { findFocusMatch } from "./focus-match"

const NOW = new Date("2026-12-30T18:00:00.000Z")

const makeMatch = (
  id: string,
  hoursFromNow: number | null,
  overrides: Partial<Match> = {}
) =>
  ({
    id,
    matchDate:
      hoursFromNow === null
        ? null
        : new Date(NOW.getTime() + hoursFromNow * 60 * 60_000).toISOString(),
    state:
      hoursFromNow !== null && hoursFromNow < 0 ? "completed" : "unstarted",
    bestOf: 3,
    ...overrides,
  }) as Match

const focusId = (matches: Match[]) => findFocusMatch(matches, NOW)?.id

describe("findFocusMatch", () => {
  it("returns undefined for an empty list", () => {
    expect(focusId([])).toBeUndefined()
  })

  it("picks the first upcoming match", () => {
    expect(
      focusId([makeMatch("past", -5), makeMatch("next", 5), makeMatch("b", 9)])
    ).toBe("next")
  })

  it.each(["inProgress", "unstarted"])(
    "prefers a recently started %s match over the next one",
    (state) => {
      expect(
        focusId([
          makeMatch("past", -5),
          makeMatch("live", -1, { state }),
          makeMatch("next", 1),
        ])
      ).toBe("live")
    }
  )

  it.each(["inProgress", "unstarted"])(
    "ignores a stale past match left as %s",
    (state) => {
      expect(
        focusId([makeMatch("stale", -48, { state }), makeMatch("next", 48)])
      ).toBe("next")
    }
  )

  it("allows a best of 5 to stay live longer than a best of 1", () => {
    const at = (bestOf: number) => [
      makeMatch("started", -4, { state: "inProgress", bestOf }),
      makeMatch("next", 2),
    ]
    expect(focusId(at(5))).toBe("started")
    expect(focusId(at(1))).toBe("next")
  })

  it("falls back to the most recent past match", () => {
    expect(
      focusId([
        makeMatch("old", -72),
        makeMatch("recent", -48),
        makeMatch("undated", null),
      ])
    ).toBe("recent")
  })
})
