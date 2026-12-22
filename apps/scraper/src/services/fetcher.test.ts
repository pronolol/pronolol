import { setTimeout } from "node:timers"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { chromium } from "playwright"
import { FetcherService, readEmbeddedHomeEvents } from "./fetcher"

vi.mock("playwright", () => ({ chromium: { launch: vi.fn() } }))

const gqlUrl = (operationName: string) =>
  `https://lolesports.com/api/gql?operationName=${operationName}&variables=%7B%7D`

const makeHomeEvents = (...ids: string[]) => ({
  data: { esports: { events: ids.map((id) => ({ id })) } },
})

const makeResponse = (
  operationName: string,
  body: unknown,
  urlSuffix = ""
) => ({
  url: () => gqlUrl(operationName) + urlSuffix,
  headers: () => ({ "content-type": "application/json" }),
  json: async () => body,
})

type FakeResponse = ReturnType<typeof makeResponse>

const makePage = ({
  embedded = [makeHomeEvents("embedded")],
  loadMorePages = [] as unknown[],
} = {}) => {
  let onResponse: (response: FakeResponse) => void = () => {}
  let waiters: {
    matches: (response: FakeResponse) => boolean
    resolve: (response: FakeResponse) => void
  }[] = []
  const remaining = [...loadMorePages]

  const emit = (response: FakeResponse) => {
    onResponse(response)
    const matched = waiters.filter((waiter) => waiter.matches(response))
    waiters = waiters.filter((waiter) => !matched.includes(waiter))
    matched.forEach((waiter) => waiter.resolve(response))
  }

  const button = {
    dispatchEvent: vi.fn(async () => {
      emit(makeResponse("homeEvents", remaining.shift(), "pageToken"))
    }),
  }

  return {
    button,
    on: vi.fn((_event: string, handler: typeof onResponse) => {
      onResponse = handler
    }),
    waitForResponse: vi.fn(
      (matches: (response: FakeResponse) => boolean) =>
        new Promise((resolve) => waiters.push({ matches, resolve }))
    ),
    goto: vi.fn(async () => {
      setTimeout(() => {
        emit(makeResponse("homeEvents", makeHomeEvents("api")))
        emit(makeResponse("GetSeasonForNavigation", { data: { seasons: [] } }))
      }, 10)
    }),
    evaluate: vi.fn(async () => embedded),
    getByText: () => ({
      filter: () => ({
        first: () => ({
          waitFor: async () => {
            if (remaining.length === 0) throw new Error("Timeout")
          },
        }),
        all: async () => [button],
      }),
    }),
    close: vi.fn(),
  }
}

const launchWith = (page: ReturnType<typeof makePage>) => {
  vi.mocked(chromium.launch).mockResolvedValue({
    newPage: async () => page,
    close: vi.fn(),
  } as never)
}

describe("FetcherService", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("waits for API calls made after navigation and puts embedded data first", async () => {
    launchWith(makePage())

    const data = await new FetcherService().fetchData(["lec"])

    expect(data["homeEvents"]).toEqual([
      makeHomeEvents("embedded"),
      makeHomeEvents("api"),
    ])
    expect(data["GetSeasonForNavigation"]).toHaveLength(1)
  })

  it("collects the matches revealed by 'Load more'", async () => {
    const page = makePage({
      loadMorePages: [makeHomeEvents("older-1"), makeHomeEvents("older-2")],
    })
    launchWith(page)

    const data = await new FetcherService().fetchData(["lec"])

    expect(page.button.dispatchEvent).toHaveBeenCalledTimes(2)
    expect(data["homeEvents"]).toContainEqual(makeHomeEvents("older-1"))
    expect(data["homeEvents"]).toContainEqual(makeHomeEvents("older-2"))
  })

  it("fails when the page embeds no matches", async () => {
    launchWith(makePage({ embedded: [] }))

    await expect(new FetcherService().fetchData(["lec"])).rejects.toThrow(
      "No matches embedded in the lolesports page"
    )
  })
})

describe("readEmbeddedHomeEvents", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const stubScripts = (...sources: string[]) =>
    vi.stubGlobal("document", {
      scripts: sources.map((textContent) => ({ textContent })),
    })

  const push = (payload: string) =>
    `(window[Symbol.for("ApolloSSRDataTransport")] ??= []).push(${payload})`

  it("reads matches from both rehydrated and streamed query results", () => {
    stubScripts(
      "throw new Error('unrelated script must not run')",
      push(
        `{"rehydrate":{"a":{"data":undefined},"b":{"data":{"esports":{"events":[{"id":"m1"}]}}}},"events":[]}`
      ),
      push(
        `{"rehydrate":{},"events":[{"type":"started"},{"type":"next","value":{"data":{"esports":{"events":[{"id":"m2"}]}}}},{"type":"next","value":{"data":{"leagues":[]}}}]}`
      )
    )

    expect(readEmbeddedHomeEvents()).toEqual([
      makeHomeEvents("m1"),
      makeHomeEvents("m2"),
    ])
  })

  it("returns nothing when the page has no embedded data", () => {
    stubScripts("var a = 1")
    expect(readEmbeddedHomeEvents()).toEqual([])
  })
})
