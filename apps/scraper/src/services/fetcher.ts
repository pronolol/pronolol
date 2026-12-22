/// <reference lib="dom" />
import { chromium, Browser, Page } from "playwright"
import { config } from "../config/scraper"
import { Event } from "../types"

type EmbeddedData = {
  esports?: { events?: unknown[] }
  [key: string]: unknown
}

type EmbeddedChunk = {
  rehydrate?: Record<string, { data?: EmbeddedData }>
  events?: { value?: { data?: EmbeddedData } }[]
}

// Runs in the browser through page.evaluate: it must stay self-contained and
// must not declare named inner functions (tsx injects a `__name` helper that
// does not exist in the page).
export const readEmbeddedHomeEvents = (): { data: EmbeddedData }[] => {
  const results: { data: EmbeddedData }[] = []
  const transportKey = Symbol.for("ApolloSSRDataTransport")

  for (const script of Array.from(globalThis.document.scripts)) {
    const source = script.textContent ?? ""
    if (!source.includes('Symbol.for("ApolloSSRDataTransport")')) continue

    // The payload is a JS literal containing `undefined`, not valid JSON.
    const sandbox: Record<symbol, EmbeddedChunk[] | undefined> = {}
    new Function("window", source)(sandbox)

    for (const chunk of sandbox[transportKey] ?? []) {
      const candidates = [
        ...Object.values(chunk.rehydrate ?? {}).map((entry) => entry.data),
        ...(chunk.events ?? []).map((event) => event.value?.data),
      ]
      for (const data of candidates) {
        if (data?.esports?.events) results.push({ data })
      }
    }
  }

  return results
}

const isOperation = (url: string, operationName: string): boolean =>
  url.includes("/api/gql") && url.includes(`operationName=${operationName}&`)

export class FetcherService {
  private browser: Browser | null = null

  async init(): Promise<void> {
    if (!this.browser) {
      console.error("🌐 Launching browser...")
      this.browser = await chromium.launch({
        headless: config.playwright.headless,
      })
    }
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close()
      this.browser = null
    }
  }

  /**
   * Navigates to the lolesports leagues page and collects the matches embedded
   * in the server-rendered HTML plus all intercepted GraphQL API calls.
   * @param leagues - A list of league slugs to scrape.
   */
  async fetchData(leagues: string[]): Promise<{ [key: string]: Event[] }> {
    await this.init()

    const page = await this.browser!.newPage()
    const allApiData: { [key: string]: unknown[] } = {}
    const responsePromises: Promise<void>[] = []

    // Set up the response interceptor
    this.setupResponseInterceptor(page, allApiData, responsePromises)

    // Navigate and wait for network to be idle
    const leaguesParam = leagues.join(",")
    const url = `${config.baseUrl}/en-GB/leagues/${leaguesParam}`
    console.error(`🔗 Navigating to ${url}...`)

    // The page only starts its API calls after the load event.
    const timeout = config.playwright.navigationTimeout
    await Promise.all([
      page.waitForResponse((r) => isOperation(r.url(), "homeEvents"), {
        timeout,
      }),
      page.waitForResponse(
        (r) => isOperation(r.url(), "GetSeasonForNavigation"),
        { timeout }
      ),
      page.goto(url, { timeout }),
    ])

    // Completed matches are only present in the server-rendered HTML.
    const embeddedHomeEvents = await page.evaluate(readEmbeddedHomeEvents)
    if (embeddedHomeEvents.length === 0) {
      throw new Error("No matches embedded in the lolesports page")
    }

    // Attempt to load more matches
    await this.loadMore(page)

    await Promise.all(responsePromises)
    await page.close()

    // Embedded data goes first so that fresher API responses override it.
    allApiData["homeEvents"] = [
      ...embeddedHomeEvents,
      ...(allApiData["homeEvents"] ?? []),
    ]

    console.error(
      `   Operations captured: ${Object.keys(allApiData).join(", ")}`
    )

    return allApiData
  }

  /**
   * Sets up a listener on the page to intercept and store GraphQL responses.
   */
  private setupResponseInterceptor(
    page: Page,
    storage: { [key: string]: unknown[] },
    responsePromises: Promise<void>[]
  ): void {
    page.on("response", async (response) => {
      const url = response.url()
      if (!url.includes("/api/gql")) return

      const contentType = response.headers()["content-type"]
      if (!contentType || !contentType.includes("application/json")) return

      const promise = (async () => {
        try {
          const json = await response.json()
          const operationMatch = url.match(/operationName=([^&]+)/)
          const operationName = operationMatch ? operationMatch[1] : "unknown"

          console.error(`📡 Captured API response from: ${operationName}`)

          if (!storage[operationName]) {
            storage[operationName] = []
          }
          storage[operationName].push(json)
        } catch (e) {
          console.error(
            `  ✗ Failed to parse JSON response from ${response.url()}: ${e}`
          )
        }
      })()
      responsePromises.push(promise)
    })
  }

  /**
   * Clicks the visible "Load More" buttons (older results, upcoming matches).
   */
  private async loadMore(page: Page): Promise<void> {
    console.error("🔄 Checking for 'Load more' buttons...")
    const { loadMoreRounds, loadMoreTimeout: timeout } = config.playwright

    const visibleButtons = page.getByText("Load more").filter({ visible: true })

    try {
      for (let round = 0; round < loadMoreRounds; round++) {
        // Buttons are hidden while a previous page of matches is loading.
        await visibleButtons.first().waitFor({ timeout })
        const buttons = await visibleButtons.all()

        // Last first: a button disappearing would shift the ones after it.
        for (const button of buttons.reverse()) {
          // click() never resolves here: the page is never "stable" in headless.
          await Promise.all([
            page.waitForResponse(
              (r) =>
                isOperation(r.url(), "homeEvents") &&
                r.url().includes("pageToken"),
              { timeout }
            ),
            button.dispatchEvent("click", undefined, { timeout }),
          ])
        }
      }
    } catch (error) {
      console.error(`   Stopped loading more matches: ${error}`)
    }
    console.error("✅ 'Load more' check complete.")
  }
}
