import { vi, describe, it, expect, beforeEach } from "vitest"
import { getHeadToHead } from "./match.service"

type Row = {
  id: string
  matchDate: Date
  state: string
  teamAId: string
  teamBId: string
  winnerId: string | null
  teamAScore: number | null
  teamBScore: number | null
  tournament: object
}

type Condition = { not?: unknown; in?: unknown[]; lt?: Date }
type Where = Record<string, unknown> & { OR?: Where[] }

const db = vi.hoisted(() => ({ rows: [] as unknown[] }))
const rows = () => db.rows as Row[]

const matchesCondition = (value: unknown, condition: unknown): boolean => {
  if (condition === null || typeof condition !== "object")
    return value === condition
  return Object.entries(condition as Condition).every(([operator, operand]) => {
    if (operator === "not") return value !== operand
    if (operator === "in") return (operand as unknown[]).includes(value)
    if (operator === "lt") return (value as Date) < (operand as Date)
    throw new Error(`Unsupported operator: ${operator}`)
  })
}

const matchesWhere = (row: Row, { OR, ...fields }: Where): boolean =>
  Object.entries(fields).every(([key, condition]) =>
    matchesCondition(row[key as keyof Row], condition)
  ) &&
  (!OR || OR.some((where) => matchesWhere(row, where)))

vi.mock("@pronolol/database", () => ({
  prisma: {
    match: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        rows().find((r) => r.id === where.id) ?? null,
      findMany: async ({ where }: { where: Where }) =>
        rows()
          .filter((r) => matchesWhere(r, where))
          .sort((a, b) => b.matchDate.getTime() - a.matchDate.getTime()),
      count: async ({ where }: { where: Where }) =>
        rows().filter((r) => matchesWhere(r, where)).length,
    },
  },
  Prisma: {},
}))

const makeRow = (id: string, day: number, overrides: Partial<Row> = {}) => ({
  id,
  matchDate: new Date(Date.UTC(2026, 0, day)),
  state: "completed",
  teamAId: "team-a",
  teamBId: "team-b",
  winnerId: "team-a",
  teamAScore: 2,
  teamBScore: 1,
  tournament: { id: "t1", name: "Spring" },
  ...overrides,
})

const current = makeRow("current", 20, {
  state: "unstarted",
  winnerId: null,
  teamAScore: null,
  teamBScore: null,
})

describe("getHeadToHead", () => {
  beforeEach(() => {
    db.rows = [current]
  })

  it("returns null when the match does not exist", async () => {
    expect(await getHeadToHead("missing")).toBeNull()
  })

  it("returns zeroes when the teams have never played", async () => {
    expect(await getHeadToHead("current")).toEqual({
      totalMeetings: 0,
      teamAWins: 0,
      teamBWins: 0,
      recentMeetings: [],
      teamAOverall: { wins: 0, played: 0 },
      teamBOverall: { wins: 0, played: 0 },
    })
  })

  it("orients wins and scores to the current match when sides were reversed", async () => {
    db.rows = [
      current,
      makeRow("same-sides", 1),
      makeRow("reversed", 2, {
        teamAId: "team-b",
        teamBId: "team-a",
        winnerId: "team-b",
        teamAScore: 3,
        teamBScore: 0,
      }),
    ]

    const result = await getHeadToHead("current")

    expect(result).toMatchObject({
      totalMeetings: 2,
      teamAWins: 1,
      teamBWins: 1,
      recentMeetings: [
        {
          id: "reversed",
          winnerId: "team-b",
          teamAScore: 0,
          teamBScore: 3,
        },
        {
          id: "same-sides",
          winnerId: "team-a",
          teamAScore: 2,
          teamBScore: 1,
        },
      ],
    })
  })

  it("ignores the current match, later matches and unfinished matches", async () => {
    db.rows = [
      makeRow("current", 20),
      makeRow("later", 21),
      makeRow("same-time", 20),
      makeRow("no-winner", 3, { winnerId: null }),
      makeRow("in-progress", 4, { state: "inProgress" }),
      makeRow("past", 1),
    ]

    const result = await getHeadToHead("current")

    expect(result?.totalMeetings).toBe(1)
    expect(result?.recentMeetings.map((m) => m.id)).toEqual(["past"])
    expect(result?.teamAOverall).toEqual({ wins: 1, played: 1 })
    expect(result?.teamBOverall).toEqual({ wins: 0, played: 1 })
  })

  it("counts all meetings while listing only the five most recent", async () => {
    db.rows = [
      current,
      ...Array.from({ length: 8 }, (_, i) =>
        makeRow(`m${i + 1}`, i + 1, {
          winnerId: i < 6 ? "team-b" : "team-a",
        })
      ),
    ]

    const result = await getHeadToHead("current")

    expect(result).toMatchObject({
      totalMeetings: 8,
      teamAWins: 2,
      teamBWins: 6,
    })
    expect(result?.recentMeetings.map((m) => m.id)).toEqual([
      "m8",
      "m7",
      "m6",
      "m5",
      "m4",
    ])
  })

  it("counts other opponents only in the overall records", async () => {
    db.rows = [
      current,
      makeRow("a-beats-c", 1, { teamBId: "team-c" }),
      makeRow("c-beats-a", 2, {
        teamAId: "team-c",
        teamBId: "team-a",
        winnerId: "team-c",
      }),
      makeRow("b-beats-c", 3, {
        teamAId: "team-b",
        teamBId: "team-c",
        winnerId: "team-b",
      }),
    ]

    const result = await getHeadToHead("current")

    expect(result?.totalMeetings).toBe(0)
    expect(result?.teamAOverall).toEqual({ wins: 1, played: 2 })
    expect(result?.teamBOverall).toEqual({ wins: 1, played: 1 })
  })
})
