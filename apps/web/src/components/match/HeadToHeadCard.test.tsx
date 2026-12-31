import { describe, it, expect } from "vitest"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { delay, http, HttpResponse } from "msw"
import { renderWithProviders } from "@/test/utils"
import { server } from "@/test/mocks/server"
import type { HeadToHead, HeadToHeadMeeting } from "@/api/generated/models"
import { HeadToHeadCard } from "./HeadToHeadCard"

const URL = "http://localhost:3000/matches/:id/head-to-head"

const match = {
  id: "match-1",
  teamA: { id: "team-a", name: "Team Alpha", tag: "TLA", logoUrl: "" },
  teamB: { id: "team-b", name: "Team Beta", tag: "TLB", logoUrl: "" },
}

const makeMeeting = (
  overrides: Partial<HeadToHeadMeeting> = {}
): HeadToHeadMeeting => ({
  id: "m1",
  matchDate: "2026-02-21T17:00:00.000Z",
  winnerId: "team-a",
  teamAScore: 2,
  teamBScore: 1,
  tournament: {
    id: "t1",
    name: "Winter Split",
    league: { id: "l1", name: "LEC", imageUrl: "" },
  },
  ...overrides,
})

const makeHistory = (overrides: Partial<HeadToHead> = {}): HeadToHead => ({
  totalMeetings: 3,
  teamAWins: 2,
  teamBWins: 1,
  recentMeetings: [makeMeeting()],
  teamAOverall: { wins: 12, played: 20 },
  teamBOverall: { wins: 5, played: 20 },
  ...overrides,
})

const mockHistory = (overrides: Partial<HeadToHead> = {}) =>
  server.use(http.get(URL, () => HttpResponse.json(makeHistory(overrides))))

describe("HeadToHeadCard", () => {
  it("shows a loading state while the history is pending", () => {
    server.use(
      http.get(URL, async () => {
        await delay("infinite")
      })
    )
    renderWithProviders(<HeadToHeadCard match={match} />)
    expect(
      screen.getByRole("status", { name: "Loading head-to-head" })
    ).toBeInTheDocument()
  })

  it("shows head-to-head and overall win rates separately", async () => {
    mockHistory()
    renderWithProviders(<HeadToHeadCard match={match} />)

    expect(await screen.findByText("3 meetings")).toBeInTheDocument()
    expect(screen.getByText("67%")).toBeInTheDocument()
    expect(screen.getByText("33%")).toBeInTheDocument()
    expect(
      screen.getByText("Overall win rate, all opponents")
    ).toBeInTheDocument()
    expect(screen.getByText("TLA 60%")).toBeInTheDocument()
    expect(screen.getByText("12 of 20 won")).toBeInTheDocument()
    expect(screen.getByText("TLB 25%")).toBeInTheDocument()
  })

  it("lists each meeting with its tournament, score and winner", async () => {
    mockHistory({
      recentMeetings: [
        makeMeeting({ winnerId: "team-b", teamAScore: 0, teamBScore: 3 }),
      ],
    })
    renderWithProviders(<HeadToHeadCard match={match} />)

    const row = await screen.findByRole("listitem")
    expect(within(row).getByText("LEC · Winter Split")).toBeInTheDocument()
    expect(row).toHaveTextContent("TLA0-3TLB")
    expect(within(row).getByText("TLB won")).toBeInTheDocument()
  })

  it("lists fewer meetings in the compact variant", async () => {
    mockHistory({
      recentMeetings: Array.from({ length: 5 }, (_, i) =>
        makeMeeting({ id: `m${i}` })
      ),
    })
    renderWithProviders(<HeadToHeadCard match={match} variant="compact" />)
    expect(await screen.findAllByRole("listitem")).toHaveLength(3)
  })

  it("shows no percentage when the teams have never met or played", async () => {
    mockHistory({
      totalMeetings: 0,
      teamAWins: 0,
      teamBWins: 0,
      recentMeetings: [],
      teamBOverall: { wins: 0, played: 0 },
    })
    renderWithProviders(<HeadToHeadCard match={match} />)

    expect(
      await screen.findByText("No previous meetings between TLA and TLB")
    ).toBeInTheDocument()
    expect(screen.getByText("TLA 60%")).toBeInTheDocument()
    expect(screen.getByText("No matches yet")).toBeInTheDocument()
    expect(screen.queryByText(/NaN|\b0%/)).not.toBeInTheDocument()
  })

  it("lets the user retry after an error", async () => {
    server.use(http.get(URL, () => HttpResponse.error(), { once: true }))
    renderWithProviders(<HeadToHeadCard match={match} />)

    await userEvent.click(await screen.findByRole("button", { name: "Retry" }))
    expect(await screen.findByText("3 meetings")).toBeInTheDocument()
  })
})
