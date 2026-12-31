import { useGetMatchesIdHeadToHead } from "@/api/generated/matches/matches"
import type {
  HeadToHead,
  HeadToHeadMeeting,
  Match,
  Team,
  TeamRecord,
} from "@/api/generated/models"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

type Variant = "full" | "compact"

type HeadToHeadCardProps = {
  match: Pick<Match, "id" | "teamA" | "teamB">
  variant?: Variant
}

type TeamsProps = { teamA: Team; teamB: Team }

const COMPACT_MEETINGS_LIMIT = 3

const toPercentage = (wins: number, played: number) =>
  Math.round((wins / played) * 100)

const formatDate = (date: string | null) =>
  date
    ? new Date(date).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Unknown date"

const TeamLogo = ({ team }: { team: Team }) => (
  <span className="w-6 h-6 shrink-0 bg-logo-bg rounded p-0.5 flex items-center justify-center">
    <img src={team.logoUrl} alt="" className="w-full h-full object-contain" />
  </span>
)

type TeamWinRateProps = {
  team: Team
  percentage: number
  wins: number
  isReversed?: boolean
}

const TeamWinRate = ({
  team,
  percentage,
  wins,
  isReversed = false,
}: TeamWinRateProps) => (
  <div
    className={cn(
      "flex items-center gap-2",
      isReversed && "flex-row-reverse text-right"
    )}
  >
    <TeamLogo team={team} />
    <div>
      <p className="text-xl font-extrabold leading-tight tabular-nums">
        {percentage}%
      </p>
      <p className="text-xs text-text-secondary">
        <span className="font-semibold text-text-primary">{team.tag}</span>{" "}
        {wins} win{wins === 1 ? "" : "s"}
      </p>
    </div>
  </div>
)

const WinRateSummary = ({
  teamA,
  teamB,
  history,
}: TeamsProps & { history: HeadToHead }) => {
  const teamAPercentage = toPercentage(history.teamAWins, history.totalMeetings)
  const teamBPercentage = 100 - teamAPercentage

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <TeamWinRate
          team={teamA}
          percentage={teamAPercentage}
          wins={history.teamAWins}
        />
        <TeamWinRate
          team={teamB}
          percentage={teamBPercentage}
          wins={history.teamBWins}
          isReversed
        />
      </div>
      <div
        className="flex h-2 gap-0.5 rounded-full overflow-hidden"
        aria-hidden
      >
        {history.teamAWins > 0 && (
          <div className="bg-primary" style={{ flexGrow: history.teamAWins }} />
        )}
        {history.teamBWins > 0 && (
          <div className="bg-warning" style={{ flexGrow: history.teamBWins }} />
        )}
      </div>
    </div>
  )
}

const MeetingRow = ({
  teamA,
  teamB,
  meeting,
}: TeamsProps & { meeting: HeadToHeadMeeting }) => {
  const isTeamAWinner = meeting.winnerId === teamA.id
  const winner = isTeamAWinner ? teamA : teamB
  const resultClass = (isWinner: boolean) =>
    isWinner ? "font-bold text-text-primary" : "text-text-secondary"

  return (
    <li className="flex items-center gap-3 py-2">
      <span
        className={cn(
          "w-1 self-stretch rounded-full shrink-0",
          isTeamAWinner ? "bg-primary" : "bg-warning"
        )}
        aria-hidden
      />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium">{formatDate(meeting.matchDate)}</p>
        <p className="text-xs text-text-secondary truncate">
          {meeting.tournament.league.name} · {meeting.tournament.name}
        </p>
      </div>
      <div className="flex items-center gap-2 text-sm tabular-nums shrink-0">
        <span className={resultClass(isTeamAWinner)}>{teamA.tag}</span>
        <span className="flex items-center gap-1 bg-surface-secondary px-2 py-0.5 rounded">
          <span className={resultClass(isTeamAWinner)}>
            {meeting.teamAScore ?? "?"}
          </span>
          <span className="text-text-secondary">-</span>
          <span className={resultClass(!isTeamAWinner)}>
            {meeting.teamBScore ?? "?"}
          </span>
        </span>
        <span className={resultClass(!isTeamAWinner)}>{teamB.tag}</span>
      </div>
      <span className="sr-only">{winner.tag} won</span>
    </li>
  )
}

type OverallRecordProps = {
  team: Team
  record: TeamRecord
  isReversed?: boolean
}

const OverallRecord = ({
  team,
  record,
  isReversed = false,
}: OverallRecordProps) => (
  <div className={cn("text-xs", isReversed && "text-right")}>
    <p className="text-sm font-semibold tabular-nums">
      {team.tag}
      {record.played > 0 && ` ${toPercentage(record.wins, record.played)}%`}
    </p>
    <p className="text-text-secondary">
      {record.played > 0
        ? `${record.wins} of ${record.played} won`
        : "No matches yet"}
    </p>
  </div>
)

const HeadToHeadSkeleton = () => (
  <div
    role="status"
    aria-label="Loading head-to-head"
    className="flex flex-col gap-3"
  >
    <div className="flex justify-between">
      <Skeleton className="h-10 w-24" />
      <Skeleton className="h-10 w-24" />
    </div>
    <Skeleton className="h-2 w-full rounded-full" />
    <Skeleton className="h-9 w-full" />
    <Skeleton className="h-9 w-full" />
    <Skeleton className="h-9 w-full" />
  </div>
)

const HeadToHeadContent = ({
  teamA,
  teamB,
  history,
  variant,
}: TeamsProps & { history: HeadToHead; variant: Variant }) => {
  const meetings =
    variant === "compact"
      ? history.recentMeetings.slice(0, COMPACT_MEETINGS_LIMIT)
      : history.recentMeetings

  return (
    <div className="flex flex-col gap-3">
      {history.totalMeetings > 0 ? (
        <>
          <WinRateSummary teamA={teamA} teamB={teamB} history={history} />
          <ul
            aria-label="Recent meetings"
            className="divide-y divide-border-light"
          >
            {meetings.map((meeting) => (
              <MeetingRow
                key={meeting.id}
                teamA={teamA}
                teamB={teamB}
                meeting={meeting}
              />
            ))}
          </ul>
        </>
      ) : (
        <p className="py-2 text-center text-sm text-text-secondary">
          No previous meetings between {teamA.tag} and {teamB.tag}
        </p>
      )}

      <div className="pt-3 border-t border-border">
        <p className="mb-1.5 text-center text-xs text-text-secondary">
          Overall win rate, all opponents
        </p>
        <div className="flex justify-between gap-4">
          <OverallRecord team={teamA} record={history.teamAOverall} />
          <OverallRecord
            team={teamB}
            record={history.teamBOverall}
            isReversed
          />
        </div>
      </div>
    </div>
  )
}

export const HeadToHeadCard = ({
  match,
  variant = "full",
}: HeadToHeadCardProps) => {
  const {
    data: history,
    isError,
    refetch,
  } = useGetMatchesIdHeadToHead(match.id)

  return (
    <Card>
      <CardContent className={cn(variant === "compact" && "p-3")}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-sm">Head-to-head</h3>
          {history && history.totalMeetings > 0 && (
            <span className="text-xs bg-background-secondary text-text-secondary px-2 py-0.5 rounded-full">
              {history.totalMeetings} meeting
              {history.totalMeetings === 1 ? "" : "s"}
            </span>
          )}
        </div>

        {history ? (
          <HeadToHeadContent
            teamA={match.teamA}
            teamB={match.teamB}
            history={history}
            variant={variant}
          />
        ) : isError ? (
          <div className="flex items-center justify-between gap-3 text-sm text-text-secondary">
            <p>History is unavailable right now</p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : (
          <HeadToHeadSkeleton />
        )}
      </CardContent>
    </Card>
  )
}
