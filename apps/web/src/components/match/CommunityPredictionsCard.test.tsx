import { describe, it, expect } from "vitest"
import { screen } from "@testing-library/react"
import { renderWithProviders } from "@/test/utils"
import type { Prediction } from "@/api/predictions"
import { CommunityPredictionsCard } from "./CommunityPredictionsCard"

const makePrediction = (
  id: string,
  overrides: Partial<Prediction> = {}
): Prediction =>
  ({
    id,
    predictedTeamAScore: 2,
    predictedTeamBScore: 0,
    isCorrect: null,
    isExact: null,
    points: null,
    team: { id: "team-a", tag: "TLA", logoUrl: "logo.png" },
    user: { id, name: id, username: id, displayUsername: id, image: null },
    ...overrides,
  }) as Prediction

const settledPredictions = [
  makePrediction("alice", { isCorrect: true, isExact: true, points: 3 }),
  makePrediction("bob", { isCorrect: true, isExact: false, points: 1 }),
  makePrediction("carol", { isCorrect: false, isExact: false, points: 0 }),
]

describe("CommunityPredictionsCard", () => {
  it("shows one result icon per prediction once the match is completed", () => {
    const { container } = renderWithProviders(
      <CommunityPredictionsCard
        predictions={settledPredictions}
        isMatchCompleted
      />
    )
    for (const label of ["Exact", "Correct", "Wrong"]) {
      expect(screen.getByRole("img", { name: label })).toBeInTheDocument()
      expect(screen.getByText(`1 ${label}`)).toBeInTheDocument()
    }
    expect(container).not.toHaveTextContent(/🏆|✓|✗/u)
  })

  it("shows no result before the match is completed", () => {
    renderWithProviders(
      <CommunityPredictionsCard
        predictions={[makePrediction("alice")]}
        isMatchCompleted={false}
      />
    )
    expect(screen.getByText("alice")).toBeInTheDocument()
    expect(screen.queryByRole("img", { name: "Exact" })).not.toBeInTheDocument()
    expect(screen.queryByText(/Exact|Correct|Wrong/)).not.toBeInTheDocument()
  })
})
