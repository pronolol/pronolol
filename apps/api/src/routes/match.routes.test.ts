import { vi, describe, it, expect, beforeAll, afterAll } from "vitest"
import type { AddressInfo } from "net"
import type { Server } from "http"
import express from "express"
import { matchRouter } from "./match.routes"

const mockGetHeadToHead = vi.fn()

vi.mock("@pronolol/database", () => ({ prisma: {}, Prisma: {} }))
vi.mock("../lib/auth", () => ({ auth: { api: { getSession: vi.fn() } } }))
vi.mock("../services/match.service", () => ({
  getHeadToHead: (...args: unknown[]) => mockGetHeadToHead(...args),
}))

describe("GET /matches/:id/head-to-head", () => {
  let server: Server

  const request = () => {
    const { port } = server.address() as AddressInfo
    return fetch(`http://127.0.0.1:${port}/matches/m1/head-to-head`)
  }

  beforeAll(async () => {
    const app = express()
    app.use("/matches", matchRouter)
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve())
    })
  })

  afterAll(() => {
    server.close()
  })

  it("returns the history of the requested match", async () => {
    mockGetHeadToHead.mockResolvedValue({ totalMeetings: 3 })

    const response = await request()

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ totalMeetings: 3 })
    expect(mockGetHeadToHead).toHaveBeenCalledWith("m1")
  })

  it("returns 404 when the match does not exist", async () => {
    mockGetHeadToHead.mockResolvedValue(null)

    expect((await request()).status).toBe(404)
  })
})
