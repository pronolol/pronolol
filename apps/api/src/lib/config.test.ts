import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

describe("config", () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("derives the cookie domain from FRONTEND_URL", async () => {
    vi.stubEnv("FRONTEND_URL", "https://example.org")
    const { FRONTEND_URL, COOKIE_DOMAIN } = await import("./config")
    expect(FRONTEND_URL).toBe("https://example.org")
    expect(COOKIE_DOMAIN).toBe(".example.org")
  })

  it("scopes cookies to pronolol when FRONTEND_URL is empty", async () => {
    vi.stubEnv("FRONTEND_URL", "")
    const { COOKIE_DOMAIN } = await import("./config")
    expect(COOKIE_DOMAIN).toBe(".pronolol.telunya.com")
  })
})
