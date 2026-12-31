import type { Match } from "@/api/generated/models"

const HOUR_MS = 60 * 60_000

const isLikelyLive = (match: Match, now: Date): boolean => {
  if (!match.matchDate || match.state === "completed") return false
  const elapsed = now.getTime() - new Date(match.matchDate).getTime()
  return elapsed >= 0 && elapsed <= (match.bestOf + 1) * HOUR_MS
}

const isUpcoming = (match: Match, now: Date): boolean =>
  !!match.matchDate &&
  match.state !== "completed" &&
  new Date(match.matchDate) > now

export const findFocusMatch = (
  matches: Match[],
  now: Date
): Match | undefined => {
  const dated = matches.filter((m) => m.matchDate)
  return (
    dated.find((m) => isLikelyLive(m, now)) ??
    dated.find((m) => isUpcoming(m, now)) ??
    dated.at(-1)
  )
}
