import { describe, it, expect } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { Avatar } from "./avatar"

const SRC = "https://cdn.discordapp.com/avatars/1/old.png"

describe("Avatar", () => {
  it("shows the image when a source is provided", () => {
    render(<Avatar src={SRC} name="alice" />)
    expect(screen.getByRole("img", { name: "alice" })).toHaveAttribute(
      "src",
      SRC
    )
    expect(screen.queryByText("A")).not.toBeInTheDocument()
  })

  it.each([
    ["alice", "A"],
    ["Jean Michel", "J"],
    ["  bob", "B"],
    ["élodie", "É"],
    ["", "?"],
    [null, "?"],
  ])("shows a single initial for %j without an image", (name, initial) => {
    render(<Avatar src={null} name={name} />)
    expect(screen.getByText(initial)).toBeInTheDocument()
    expect(screen.queryByRole("img")).not.toBeInTheDocument()
  })

  it("falls back to the initial when the image fails to load", () => {
    render(<Avatar src={SRC} name="alice" />)
    fireEvent.error(screen.getByRole("img"))
    expect(screen.getByText("A")).toBeInTheDocument()
    expect(screen.queryByRole("img")).not.toBeInTheDocument()
  })

  it("tries again when the source changes after a failure", () => {
    const { rerender } = render(<Avatar src={SRC} name="alice" />)
    fireEvent.error(screen.getByRole("img"))
    rerender(<Avatar src={`${SRC}?new`} name="alice" />)
    expect(screen.getByRole("img")).toHaveAttribute("src", `${SRC}?new`)
  })
})
