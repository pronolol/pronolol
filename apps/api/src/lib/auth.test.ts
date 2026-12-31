import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@pronolol/database", () => ({
  prisma: {
    verification: {
      create: vi.fn(async ({ data }) => ({ id: "verification-1", ...data })),
    },
  },
}))

describe("auth", () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("FRONTEND_URL", "https://pronolol.telunya.com")
    vi.stubEnv("BETTER_AUTH_URL", "https://api.pronolol.telunya.com")
    vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-that-is-at-least-32-chars")
    vi.stubEnv("DISCORD_CLIENT_ID", "client-id")
    vi.stubEnv("DISCORD_CLIENT_SECRET", "client-secret")
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("trusts only the frontend and scopes session cookies to it", async () => {
    const { auth } = await import("./auth")
    const context = await auth.$context

    expect(auth.options.trustedOrigins).toEqual([
      "https://pronolol.telunya.com",
    ])
    expect(context.authCookies.sessionToken.attributes).toMatchObject({
      domain: ".pronolol.telunya.com",
      secure: true,
      sameSite: "none",
    })
  })

  it("sends Discord back to the API callback URL", async () => {
    const { auth } = await import("./auth")
    const { url } = await auth.api.signInSocial({
      body: {
        provider: "discord",
        callbackURL: "https://pronolol.telunya.com/callback",
        disableRedirect: true,
      },
    })

    expect(new globalThis.URL(url!).searchParams.get("redirect_uri")).toBe(
      "https://api.pronolol.telunya.com/auth/callback/discord"
    )
  })
})
