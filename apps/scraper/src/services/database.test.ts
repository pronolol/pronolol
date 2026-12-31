import { beforeEach, describe, expect, it, vi } from "vitest"
import { prisma } from "@pronolol/database"
import { DatabaseService } from "./database"
import { NormalizedMatch, NormalizedTournament, ScraperOutput } from "../types"

const tx = vi.hoisted(() => ({
  match: { upsert: vi.fn() },
  prediction: { findMany: vi.fn(), update: vi.fn() },
}))

vi.mock("@pronolol/database", () => ({
  prisma: {
    $transaction: vi.fn((run: (client: typeof tx) => Promise<void>) => run(tx)),
    league: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    tournament: { upsert: vi.fn() },
  },
}))

const makeTournament = (
  overrides: Partial<NormalizedTournament> = {}
): NormalizedTournament => ({
  id: "tournament-1",
  name: "Winter 2027",
  startTime: "2027-01-15T16:00:00Z",
  type: "REGIONAL",
  league: {
    id: "league-1",
    name: "LEC",
    image: "lec.png",
    region: "EMEA",
    regionSlug: "emea",
  },
  ...overrides,
})

const makeOutput = (tournaments: NormalizedTournament[]): ScraperOutput => ({
  leagues: tournaments.map((t) => t.league),
  teams: [],
  matches: [],
  tournaments,
  metadata: { scrapedAt: "", dateRange: { start: "", end: "" } },
})

describe("DatabaseService tournaments", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, "error").mockImplementation(() => {})
  })

  it("creates a provisional tournament without overwriting an existing one", async () => {
    await new DatabaseService().saveScrapedData(
      makeOutput([makeTournament({ provisional: true })])
    )

    expect(prisma.tournament.upsert).toHaveBeenCalledWith({
      where: { id: "tournament-1" },
      update: {},
      create: expect.objectContaining({
        id: "tournament-1",
        leagueId: "league-1",
        name: "Winter 2027",
        type: "REGIONAL",
      }),
    })
  })

  it("updates an existing tournament with official details", async () => {
    await new DatabaseService().saveScrapedData(
      makeOutput([makeTournament({ endTime: "2027-03-01T22:59:00Z" })])
    )

    expect(prisma.tournament.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: {
          name: "Winter 2027",
          startDate: "2027-01-15T16:00:00Z",
          endDate: "2027-03-01T22:59:00Z",
          type: "REGIONAL",
        },
      })
    )
  })
})

const makeMatch = (
  overrides: Partial<NormalizedMatch> = {}
): NormalizedMatch => ({
  id: "match-1",
  date: "2027-01-20T18:00:00Z",
  state: "unstarted",
  bestOf: 3,
  team1: { id: "team-a", name: "Team A", tag: "TLA", logo: "a.png" },
  team2: { id: "team-b", name: "Team B", tag: "TLB", logo: "b.png" },
  league: { id: "league-1", name: "LEC", slug: "lec" },
  tournament: { id: "tournament-1", name: "Winter 2027" },
  stage: "Week 1",
  ...overrides,
})

describe("DatabaseService matches", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, "error").mockImplementation(() => {})
  })

  it("updates the date of an existing match when it is rescheduled", async () => {
    await new DatabaseService().saveScrapedData({
      ...makeOutput([]),
      matches: [makeMatch({ date: "2027-01-21T16:00:00Z" })],
    })

    expect(tx.match.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "match-1" },
        update: expect.objectContaining({
          matchDate: new Date("2027-01-21T16:00:00Z"),
        }),
      })
    )
  })
})
