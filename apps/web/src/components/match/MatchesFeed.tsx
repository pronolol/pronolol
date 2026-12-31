import { useMemo, useLayoutEffect, useRef } from "react"
import { useNavigate } from "react-router-dom"
import { useMatchesFeed } from "@/hooks/useMatchesFeed"
import { useMatchFilters } from "@/hooks/useMatchFilters"
import {
  usePredictionWizard,
  isPredictionLocked,
} from "@/hooks/usePredictionWizard"
import { MatchCard } from "@/components/match/MatchCard"
import { MatchFeedFilters } from "@/components/match/MatchFeedFilters"
import { DayHeader } from "@/components/match/DayHeader"
import { PredictAllBanner } from "@/components/match/PredictAllBanner"
import { PredictionWizardModal } from "@/components/match/PredictionWizardModal"
import { Skeleton } from "@/components/ui/skeleton"
import { findFocusMatch } from "@/lib/focus-match"
import type { Match } from "@/api/generated/models"

type DayHeaderItem = { type: "header"; id: string; date: Date }
type MatchItem = { type: "match"; match: Match }
type ListItem = DayHeaderItem | MatchItem

const formatMatchTime = (date: Date, isCompleted: boolean): string => {
  if (isCompleted) return "Completed"
  return date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
}

const createListData = (matches: Match[]): ListItem[] => {
  const items: ListItem[] = []
  let currentDay: string | null = null

  for (const match of matches) {
    if (!match.matchDate) continue
    const date = new Date(match.matchDate)
    const dayKey = date.toDateString()

    if (dayKey !== currentDay) {
      currentDay = dayKey
      items.push({ type: "header", id: `header-${dayKey}`, date })
    }
    items.push({ type: "match", match })
  }

  return items
}

const findScrollTargetIndex = (items: ListItem[], matches: Match[]): number => {
  const focusMatch = findFocusMatch(matches, new Date())
  const index = items.findIndex(
    (item) => item.type === "match" && item.match.id === focusMatch?.id
  )
  return items[index - 1]?.type === "header" ? index - 1 : index
}

const USER_INPUT_EVENTS = ["wheel", "pointerdown", "keydown"]

export const MatchesFeed = () => {
  const navigate = useNavigate()
  const { leagues, selectedLeagueIds, toggleLeague, clearLeagues } =
    useMatchFilters()

  const {
    data,
    isLoading,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    fetchPreviousPage,
    hasPreviousPage,
    isFetchingPreviousPage,
    refetch,
    isRefetching,
  } = useMatchesFeed(selectedLeagueIds)

  const allMatches = useMemo((): Match[] => {
    if (!data?.pages) return []
    const flat = data.pages.flat()
    const seen = new Set<string>()
    return flat.filter((m) => {
      if (seen.has(m.id)) return false
      seen.add(m.id)
      return true
    })
  }, [data?.pages])

  const listData = useMemo(() => createListData(allMatches), [allMatches])

  const unpredictedCount = useMemo(
    () =>
      allMatches.filter(
        (m) =>
          m.matchDate &&
          m.state !== "completed" &&
          !isPredictionLocked(m.matchDate) &&
          !m.myPrediction
      ).length,
    [allMatches]
  )

  const wizard = usePredictionWizard(allMatches)

  const feedRef = useRef<HTMLDivElement>(null)
  const stickyBarRef = useRef<HTMLDivElement>(null)
  const scrollTargetRef = useRef<HTMLDivElement>(null)
  const scrollTargetIndex = useMemo(
    () => findScrollTargetIndex(listData, allMatches),
    [listData, allMatches]
  )
  const filterKey = selectedLeagueIds.join(",")
  const isListShown = !isLoading && !error && listData.length > 0

  useLayoutEffect(() => {
    const feed = feedRef.current
    const stickyBar = stickyBarRef.current
    const target = scrollTargetRef.current
    if (!isListShown || !feed || !stickyBar || !target) return

    const alignTarget = () => {
      const stickyTop = parseFloat(getComputedStyle(stickyBar).top) || 0
      target.style.scrollMarginTop = `${stickyTop + stickyBar.offsetHeight}px`
      target.scrollIntoView({ behavior: "instant", block: "start" })
    }

    const observer = new ResizeObserver(alignTarget)
    const stopAligning = () => {
      observer.disconnect()
      for (const event of USER_INPUT_EVENTS) {
        window.removeEventListener(event, stopAligning)
      }
    }

    alignTarget()
    observer.observe(feed)
    for (const event of USER_INPUT_EVENTS) {
      window.addEventListener(event, stopAligning, { passive: true })
    }
    return stopAligning
  }, [filterKey, isListShown])

  return (
    <div ref={feedRef} className="flex flex-col gap-0">
      {wizard.isOpen && (
        <PredictionWizardModal
          isOpen={wizard.isOpen}
          currentMatch={wizard.currentMatch}
          progress={wizard.progress}
          phase={wizard.phase}
          skippedCount={wizard.skippedCount}
          onSkip={wizard.skip}
          onAdvance={wizard.advance}
          onStartReview={wizard.startReview}
          onClose={wizard.close}
        />
      )}

      <div
        ref={stickyBarRef}
        className="sticky top-11 sm:top-14 z-10 -mx-4 bg-background-secondary/95 backdrop-blur-sm border-b border-border/60 pt-1"
      >
        <MatchFeedFilters
          leagues={leagues}
          selectedLeagueIds={selectedLeagueIds}
          onLeagueToggle={toggleLeague}
          onClearLeagues={clearLeagues}
        />
        <PredictAllBanner count={unpredictedCount} onStart={wizard.open} />
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center min-h-[40vh] gap-4">
          <p className="text-text-secondary">Failed to load matches</p>
          <button
            onClick={() => refetch()}
            className="text-primary text-sm font-medium hover:underline"
          >
            Try again
          </button>
        </div>
      ) : listData.length === 0 ? (
        <div className="flex flex-col items-center justify-center min-h-[40vh]">
          <p className="text-text-secondary">No matches found</p>
        </div>
      ) : (
        <>
          {hasPreviousPage && (
            <button
              onClick={() => fetchPreviousPage()}
              disabled={isFetchingPreviousPage}
              className="w-full py-3 text-sm font-medium text-primary hover:underline disabled:opacity-50"
            >
              {isFetchingPreviousPage ? "Loading..." : "Load earlier matches"}
            </button>
          )}
          {isFetchingPreviousPage && (
            <div className="flex justify-center py-4">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          )}
          {isRefetching && (
            <div className="text-center py-2 text-xs text-text-muted">
              Refreshing...
            </div>
          )}
          {listData.map((item, index) => {
            const itemRef =
              index === scrollTargetIndex ? scrollTargetRef : undefined

            if (item.type === "header") {
              return (
                <div key={item.id} ref={itemRef}>
                  <DayHeader date={item.date} />
                </div>
              )
            }

            const match = item.match
            const matchDate = match.matchDate ? new Date(match.matchDate) : null
            const isCompleted = match.state === "completed"
            const myPrediction = match.myPrediction

            return (
              <div key={match.id} ref={itemRef} className="px-0 py-1.5">
                <MatchCard
                  teamA={{
                    name: match.teamA.tag,
                    logoUrl: match.teamA.logoUrl,
                  }}
                  teamB={{
                    name: match.teamB.tag,
                    logoUrl: match.teamB.logoUrl,
                  }}
                  matchTime={
                    matchDate ? formatMatchTime(matchDate, isCompleted) : "TBD"
                  }
                  league={`${match.tournament.league.name} - ${match.tournament.name}`}
                  score={
                    match.teamAScore !== null && match.teamBScore !== null
                      ? { teamA: match.teamAScore, teamB: match.teamBScore }
                      : undefined
                  }
                  prediction={
                    myPrediction
                      ? {
                          teamTag: myPrediction.team.tag,
                          teamLogoUrl: myPrediction.team.logoUrl,
                          scoreA: myPrediction.predictedTeamAScore,
                          scoreB: myPrediction.predictedTeamBScore,
                          isCorrect: myPrediction.isCorrect,
                          isExact: myPrediction.isExact,
                        }
                      : undefined
                  }
                  onPress={() => navigate(`/matches/${match.id}`)}
                />
              </div>
            )
          })}
          {isFetchingNextPage && (
            <div className="flex justify-center py-4">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          )}
          {hasNextPage && (
            <button
              onClick={() => fetchNextPage()}
              disabled={isFetchingNextPage}
              className="w-full py-3 text-sm font-medium text-primary hover:underline disabled:opacity-50"
            >
              {isFetchingNextPage ? "Loading..." : "Load more matches"}
            </button>
          )}
        </>
      )}
    </div>
  )
}
