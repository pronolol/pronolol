import { prisma, Prisma } from "@pronolol/database"
import { GetMatchesQuery, HeadToHeadDTO } from "../dto/match.dto"
import { z } from "zod"
import { MyPredictionSchema } from "../dto/prediction.dto"

type MyPrediction = z.infer<typeof MyPredictionSchema>

const teamSelect = {
  select: { id: true, name: true, tag: true, logoUrl: true },
} as const

const tournamentSelect = {
  select: {
    id: true,
    name: true,
    league: { select: { id: true, name: true, imageUrl: true } },
  },
} as const

const matchInclude = {
  teamA: teamSelect,
  teamB: teamSelect,
  winner: teamSelect,
  tournament: tournamentSelect,
} as const

const predictionSelect = {
  select: {
    matchId: true,
    teamId: true,
    predictedTeamAScore: true,
    predictedTeamBScore: true,
    isCorrect: true,
    isExact: true,
    points: true,
    team: { select: { id: true, tag: true, logoUrl: true } },
  },
} as const

const attachMyPredictions = async <T extends { id: string }>(
  matches: T[],
  userId: string
): Promise<(T & { myPrediction: MyPrediction | null })[]> => {
  const predictions = await prisma.prediction.findMany({
    where: { userId, matchId: { in: matches.map((m) => m.id) } },
    ...predictionSelect,
  })
  const byMatchId = new Map(predictions.map((p) => [p.matchId, p]))
  return matches.map((m) => ({
    ...m,
    myPrediction: byMatchId.get(m.id) ?? null,
  }))
}

export const getMatches = async (query: GetMatchesQuery, userId?: string) => {
  const limit = query.limit ?? 20
  const cursorDate = query.cursor ? new Date(query.cursor) : new Date()

  let matches: Awaited<
    ReturnType<typeof prisma.match.findMany<{ include: typeof matchInclude }>>
  >

  if (query.direction === "around") {
    const halfLimit = Math.floor(limit / 2)
    const baseWhere: Prisma.MatchWhereInput =
      query.leagueId && query.leagueId.length > 0
        ? { tournament: { leagueId: { in: query.leagueId } } }
        : {}

    // Fetch up to `limit` from each side so we can compensate when one side
    // has fewer items than halfLimit (e.g. few future matches → take more past).
    const [before, after] = await Promise.all([
      prisma.match.findMany({
        where: { ...baseWhere, matchDate: { lt: cursorDate } },
        include: matchInclude,
        orderBy: { matchDate: "desc" },
        take: limit,
      }),
      prisma.match.findMany({
        where: { ...baseWhere, matchDate: { gte: cursorDate } },
        include: matchInclude,
        orderBy: { matchDate: "asc" },
        take: limit,
      }),
    ])

    // Fill up to `limit` total, prioritising "after" up to halfLimit then
    // compensating from "before" if "after" is short (and vice-versa).
    const afterCount = Math.min(
      after.length,
      halfLimit + Math.max(0, halfLimit - before.length)
    )
    const beforeCount = Math.min(before.length, limit - afterCount)

    matches = [
      ...before.slice(0, beforeCount).reverse(),
      ...after.slice(0, afterCount),
    ]
  } else {
    const where: Prisma.MatchWhereInput = {}
    if (query.leagueId && query.leagueId.length > 0) {
      where.tournament = { leagueId: { in: query.leagueId } }
    }

    if (query.direction === "before") {
      where.matchDate = { lt: cursorDate }
    } else if (query.direction === "after") {
      where.matchDate = { gt: cursorDate }
    } else if (query.state) {
      const now = new Date()
      if (query.state === "upcoming") {
        where.matchDate = { gte: now }
        where.state = { not: "completed" }
      } else if (query.state === "completed") {
        where.state = "completed"
      } else if (query.state === "inProgress") {
        where.matchDate = { lte: now }
        where.state = { not: "completed" }
      }
    }

    const orderBy: Prisma.MatchOrderByWithRelationInput = {
      matchDate:
        query.direction === "before"
          ? "desc"
          : query.state === "completed"
            ? "desc"
            : "asc",
    }

    const result = await prisma.match.findMany({
      where,
      include: matchInclude,
      orderBy,
      take: limit,
      ...(query.offset && { skip: query.offset }),
    })

    matches = query.direction === "before" ? result.reverse() : result
  }

  if (userId) return attachMyPredictions(matches, userId)
  return matches.map((m) => ({ ...m, myPrediction: null }))
}

export const findMatchById = async (id: string) => {
  return prisma.match.findUnique({ where: { id } })
}

export const getMatchById = async (id: string, userId?: string) => {
  const match = await prisma.match.findUnique({
    where: { id },
    include: matchInclude,
  })
  if (!match) return null
  if (!userId) return { ...match, myPrediction: null }

  const [matchWithPrediction] = await attachMyPredictions([match], userId)
  return matchWithPrediction
}

const RECENT_MEETINGS_LIMIT = 5

const getOverallRecord = async (
  teamId: string,
  finishedBefore: Prisma.MatchWhereInput
) => {
  const playedByTeam: Prisma.MatchWhereInput = {
    ...finishedBefore,
    OR: [{ teamAId: teamId }, { teamBId: teamId }],
  }
  const [wins, played] = await Promise.all([
    prisma.match.count({ where: { ...playedByTeam, winnerId: teamId } }),
    prisma.match.count({ where: playedByTeam }),
  ])
  return { wins, played }
}

export const getHeadToHead = async (
  matchId: string
): Promise<HeadToHeadDTO | null> => {
  const match = await findMatchById(matchId)
  if (!match) return null

  const { teamAId, teamBId } = match
  const finishedBefore: Prisma.MatchWhereInput = {
    id: { not: match.id },
    state: "completed",
    winnerId: { not: null },
    matchDate: { lt: match.matchDate },
  }

  const [meetings, teamAOverall, teamBOverall] = await Promise.all([
    prisma.match.findMany({
      where: {
        ...finishedBefore,
        winnerId: { in: [teamAId, teamBId] },
        OR: [
          { teamAId, teamBId },
          { teamAId: teamBId, teamBId: teamAId },
        ],
      },
      select: {
        id: true,
        matchDate: true,
        teamAId: true,
        winnerId: true,
        teamAScore: true,
        teamBScore: true,
        tournament: tournamentSelect,
      },
      orderBy: { matchDate: "desc" },
    }),
    getOverallRecord(teamAId, finishedBefore),
    getOverallRecord(teamBId, finishedBefore),
  ])

  const teamAWins = meetings.filter((m) => m.winnerId === teamAId).length

  return {
    totalMeetings: meetings.length,
    teamAWins,
    teamBWins: meetings.length - teamAWins,
    recentMeetings: meetings.slice(0, RECENT_MEETINGS_LIMIT).map((m) => {
      const isReversed = m.teamAId !== teamAId
      return {
        id: m.id,
        matchDate: m.matchDate,
        winnerId: m.winnerId!,
        teamAScore: isReversed ? m.teamBScore : m.teamAScore,
        teamBScore: isReversed ? m.teamAScore : m.teamBScore,
        tournament: m.tournament,
      }
    }),
    teamAOverall,
    teamBOverall,
  }
}
