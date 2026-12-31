import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import {
  screen,
  waitFor,
  fireEvent,
  within,
  act,
  render,
} from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter } from "react-router-dom"
import { http, HttpResponse } from "msw"
import { server } from "@/test/mocks/server"
import { renderWithProviders } from "@/test/utils"
import { MatchesFeed } from "./MatchesFeed"

const API_URL = "http://localhost:3000"

const makeMatch = (id: string, matchDate: string) => ({
  id,
  matchDate,
  state: "upcoming",
  bestOf: 3,
  stage: null,
  teamAScore: null,
  teamBScore: null,
  winner: null,
  teamA: { id: "team-a", name: "Team Alpha", tag: "TLA", logoUrl: "" },
  teamB: { id: "team-b", name: "Team Beta", tag: "TLB", logoUrl: "" },
  tournament: {
    id: "t1",
    name: "Spring Split",
    league: { id: "l1", name: "LEC", imageUrl: "" },
  },
  myPrediction: null,
})

const hoursFromNow = (hours: number) =>
  new Date(Date.now() + hours * 60 * 60_000).toISOString()

const makeTaggedMatch = (
  tag: string,
  hours: number,
  state = hours < 0 ? "completed" : "unstarted"
) => {
  const match = makeMatch(tag, hoursFromNow(hours))
  return { ...match, state, teamA: { ...match.teamA, tag } }
}

const scrollIntoView = vi.fn()
let notifyResize: () => void = () => {}

class ResizeObserverMock {
  private callback: () => void
  constructor(callback: () => void) {
    this.callback = callback
  }
  observe = () => {
    notifyResize = this.callback
  }
  unobserve = () => {}
  disconnect = () => {
    notifyResize = () => {}
  }
}

const lastScrollTarget = () => {
  const target = scrollIntoView.mock.contexts.at(-1)
  if (!target) throw new Error("scrollIntoView was not called")
  return target as HTMLElement
}

const mockFeed = (matches: ReturnType<typeof makeTaggedMatch>[]) =>
  server.use(http.get(`${API_URL}/matches`, () => HttpResponse.json(matches)))

beforeEach(() => {
  scrollIntoView.mockClear()
  vi.stubGlobal("ResizeObserver", ResizeObserverMock)
  Element.prototype.scrollIntoView = scrollIntoView
})

afterEach(() => {
  vi.useRealTimers()
})

const futureDate = () => new Date(Date.now() + 60 * 60_000).toISOString()

describe("MatchesFeed", () => {
  describe("Load More buttons", () => {
    it("shows both buttons after initial load when more pages exist", async () => {
      // Default handler returns 1 match with direction=around (size guard skipped)
      // → both hasPreviousPage and hasNextPage are true
      renderWithProviders(<MatchesFeed />)

      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Load more matches" })
        ).toBeInTheDocument()
      )
      expect(
        screen.getByRole("button", { name: "Load earlier matches" })
      ).toBeInTheDocument()
    })

    it("fetches next page when Load more is clicked", async () => {
      let nextPageRequested = false

      server.use(
        http.get(`${API_URL}/matches`, ({ request }) => {
          const direction = new URL(request.url).searchParams.get("direction")
          if (direction === "after") nextPageRequested = true
          return HttpResponse.json([makeMatch("m1", futureDate())])
        })
      )

      renderWithProviders(<MatchesFeed />)

      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Load more matches" })
        ).toBeInTheDocument()
      )
      fireEvent.click(screen.getByRole("button", { name: "Load more matches" }))

      await waitFor(() => expect(nextPageRequested).toBe(true))
    })

    it("fetches previous page when Load earlier is clicked", async () => {
      let prevPageRequested = false

      server.use(
        http.get(`${API_URL}/matches`, ({ request }) => {
          const direction = new URL(request.url).searchParams.get("direction")
          if (direction === "before") prevPageRequested = true
          return HttpResponse.json([makeMatch("m1", futureDate())])
        })
      )

      renderWithProviders(<MatchesFeed />)

      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Load earlier matches" })
        ).toBeInTheDocument()
      )
      fireEvent.click(
        screen.getByRole("button", { name: "Load earlier matches" })
      )

      await waitFor(() => expect(prevPageRequested).toBe(true))
    })

    it("hides Load more button when no next page remains", async () => {
      server.use(
        http.get(`${API_URL}/matches`, ({ request }) => {
          const direction = new URL(request.url).searchParams.get("direction")
          // After-page returns empty → hasNextPage becomes false
          return HttpResponse.json(
            direction === "after" ? [] : [makeMatch("m1", futureDate())]
          )
        })
      )

      renderWithProviders(<MatchesFeed />)

      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Load more matches" })
        ).toBeInTheDocument()
      )
      fireEvent.click(screen.getByRole("button", { name: "Load more matches" }))

      await waitFor(() =>
        expect(
          screen.queryByRole("button", { name: "Load more matches" })
        ).not.toBeInTheDocument()
      )
    })

    it("hides Load earlier button when no previous page remains", async () => {
      server.use(
        http.get(`${API_URL}/matches`, ({ request }) => {
          const direction = new URL(request.url).searchParams.get("direction")
          // Before-page returns empty → hasPreviousPage becomes false
          return HttpResponse.json(
            direction === "before" ? [] : [makeMatch("m1", futureDate())]
          )
        })
      )

      renderWithProviders(<MatchesFeed />)

      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Load earlier matches" })
        ).toBeInTheDocument()
      )
      fireEvent.click(
        screen.getByRole("button", { name: "Load earlier matches" })
      )

      await waitFor(() =>
        expect(
          screen.queryByRole("button", { name: "Load earlier matches" })
        ).not.toBeInTheDocument()
      )
    })
  })

  describe("PredictAllBanner in sticky area", () => {
    it("shows prediction banner when unpredicted matches exist", async () => {
      server.use(
        http.get(`${API_URL}/matches`, () =>
          HttpResponse.json([makeMatch("m1", futureDate())])
        )
      )

      renderWithProviders(<MatchesFeed />)

      await waitFor(() =>
        expect(screen.getByText(/match.*to predict/i)).toBeInTheDocument()
      )
    })

    it("does not show prediction banner when all matches are predicted", async () => {
      const predictedMatch = {
        ...makeMatch("m1", futureDate()),
        myPrediction: {
          id: "pred-1",
          teamId: "team-a",
          predictedTeamAScore: 2,
          predictedTeamBScore: 0,
          isCorrect: null,
          isExact: null,
          team: { id: "team-a", name: "Team Alpha", tag: "TLA", logoUrl: "" },
        },
      }

      server.use(
        http.get(`${API_URL}/matches`, () =>
          HttpResponse.json([predictedMatch])
        )
      )

      renderWithProviders(<MatchesFeed />)

      // Wait for matches to load first
      await waitFor(() => expect(screen.getByText("TLA")).toBeInTheDocument())

      expect(screen.queryByText(/match.*to predict/i)).not.toBeInTheDocument()
    })
  })

  describe("initial scroll", () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] })
      vi.setSystemTime(new Date(2026, 11, 30, 14, 0))
    })

    it("targets the next match day when there is no match today", async () => {
      mockFeed([
        makeTaggedMatch("OLD", -24 * 60),
        makeTaggedMatch("PAST", -24 * 58),
        makeTaggedMatch("NEXT", 24 * 10),
        makeTaggedMatch("LATER", 24 * 12),
      ])
      renderWithProviders(<MatchesFeed />)
      await screen.findByText("NEXT")

      await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())
      expect(lastScrollTarget()).toHaveTextContent("Saturday, January 9")
      expect(lastScrollTarget().nextElementSibling).toHaveTextContent("NEXT")
    })

    it("targets the next match rather than the start of today", async () => {
      mockFeed([
        makeTaggedMatch("DONE", -5),
        makeTaggedMatch("NEXT", 2),
        makeTaggedMatch("LATER", 5),
      ])
      renderWithProviders(<MatchesFeed />)
      await screen.findByText("NEXT")

      await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())
      expect(within(lastScrollTarget()).getByText("NEXT")).toBeInTheDocument()
    })

    it("targets a match in progress", async () => {
      mockFeed([
        makeTaggedMatch("DONE", -5),
        makeTaggedMatch("LIVE", -1, "inProgress"),
        makeTaggedMatch("NEXT", 2),
      ])
      renderWithProviders(<MatchesFeed />)
      await screen.findByText("LIVE")

      await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())
      expect(within(lastScrollTarget()).getByText("LIVE")).toBeInTheDocument()
    })

    it("ignores a stale past match that was never completed", async () => {
      mockFeed([
        makeTaggedMatch("STALE", -24 * 30, "inProgress"),
        makeTaggedMatch("DONE", -5),
        makeTaggedMatch("NEXT", 2),
      ])
      renderWithProviders(<MatchesFeed />)
      await screen.findByText("NEXT")

      await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())
      expect(within(lastScrollTarget()).getByText("NEXT")).toBeInTheDocument()
    })

    it("targets the most recent match when all are past", async () => {
      mockFeed([
        makeTaggedMatch("OLD", -24 * 60),
        makeTaggedMatch("EARLIER", -24 * 50 - 2),
        makeTaggedMatch("RECENT", -24 * 50),
      ])
      renderWithProviders(<MatchesFeed />)
      await screen.findByText("RECENT")

      await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())
      expect(within(lastScrollTarget()).getByText("RECENT")).toBeInTheDocument()
    })

    it("scrolls again on filter change, including back to cached data", async () => {
      server.use(
        http.get(`${API_URL}/matches`, ({ request }) => {
          const league = new URL(request.url).searchParams.get("leagueId")
          return HttpResponse.json(
            league
              ? [makeTaggedMatch("LEC1", -5), makeTaggedMatch("LEC2", 1)]
              : [makeTaggedMatch("ALL1", -5), makeTaggedMatch("ALL2", 1)]
          )
        })
      )
      const client = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: Infinity } },
      })
      render(
        <QueryClientProvider client={client}>
          <MemoryRouter>
            <MatchesFeed />
          </MemoryRouter>
        </QueryClientProvider>
      )
      await screen.findByText("ALL2")
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())

      scrollIntoView.mockClear()
      fireEvent.click(await screen.findByAltText("LEC"))
      await screen.findByText("LEC2")
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())
      expect(within(lastScrollTarget()).getByText("LEC2")).toBeInTheDocument()

      scrollIntoView.mockClear()
      fireEvent.click(screen.getByRole("button", { name: "All" }))
      await screen.findByText("ALL2")
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())
      expect(within(lastScrollTarget()).getByText("ALL2")).toBeInTheDocument()
    })

    it("does not scroll again after loading earlier matches", async () => {
      server.use(
        http.get(`${API_URL}/matches`, ({ request }) =>
          HttpResponse.json(
            new URL(request.url).searchParams.get("direction") === "before"
              ? [makeTaggedMatch("EARLIER", -24 * 90)]
              : [makeTaggedMatch("PAST", -24 * 60), makeTaggedMatch("NEXT", 48)]
          )
        )
      )
      renderWithProviders(<MatchesFeed />)
      const button = await screen.findByRole("button", {
        name: "Load earlier matches",
      })
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())

      scrollIntoView.mockClear()
      fireEvent.pointerDown(button)
      fireEvent.click(button)
      await screen.findByText("EARLIER")
      act(() => notifyResize())

      expect(scrollIntoView).not.toHaveBeenCalled()
    })

    it("realigns after a layout shift only until the user interacts", async () => {
      mockFeed([makeTaggedMatch("PAST", -48), makeTaggedMatch("NEXT", 48)])
      renderWithProviders(<MatchesFeed />)
      await screen.findByText("NEXT")
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())
      const target = lastScrollTarget()

      scrollIntoView.mockClear()
      act(() => notifyResize())
      expect(lastScrollTarget()).toBe(target)

      scrollIntoView.mockClear()
      fireEvent.wheel(window)
      act(() => notifyResize())
      expect(scrollIntoView).not.toHaveBeenCalled()
    })
  })
})
