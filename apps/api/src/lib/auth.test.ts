import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const db = vi.hoisted(() => ({
  user: { findFirst: vi.fn() },
  account: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
}))

vi.mock("@pronolol/database", () => ({
  prisma: {
    ...db,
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

  it("refuses to link Discord to an account with an unverified email", async () => {
    db.account.findMany.mockResolvedValue([])
    db.account.findFirst.mockResolvedValue(null)
    db.user.findFirst.mockResolvedValue({
      id: "user-1",
      name: "Squatter",
      email: "victim@example.com",
      emailVerified: false,
      account: [],
    })

    const { auth } = await import("./auth")
    const { handleOAuthUserInfo } = await import("better-auth/oauth2")
    const context = await auth.$context
    const result = await handleOAuthUserInfo(
      { context } as unknown as Parameters<typeof handleOAuthUserInfo>[0],
      {
        userInfo: {
          id: "discord-1",
          name: "Victim",
          email: "victim@example.com",
          emailVerified: true,
        },
        account: { providerId: "discord", accountId: "discord-1" },
      }
    )

    expect(db.user.findFirst).toHaveBeenCalled()
    expect(result.error).toBe("account not linked")
    expect(db.account.create).not.toHaveBeenCalled()
  })
})
