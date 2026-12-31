import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { http, HttpResponse } from "msw"
import { server } from "@/test/mocks/server"
import { MatchDetailPage } from "./MatchDetailPage"

const renderPage = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={["/matches/match-1"]}>
        <Routes>
          <Route path="/matches/:id" element={<MatchDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )

describe("MatchDetailPage", () => {
  it("shows the head-to-head history before the user has predicted", async () => {
    renderPage()

    expect(await screen.findByText("3 meetings")).toBeInTheDocument()
    expect(screen.getByText("Make Your Prediction")).toBeInTheDocument()
  })

  it("still lets the user predict when the history fails to load", async () => {
    server.use(
      http.get("http://localhost:3000/matches/:id/head-to-head", () =>
        HttpResponse.error()
      )
    )
    renderPage()

    expect(
      await screen.findByText("History is unavailable right now")
    ).toBeInTheDocument()
    expect(screen.getByText("Make Your Prediction")).toBeInTheDocument()
  })
})
