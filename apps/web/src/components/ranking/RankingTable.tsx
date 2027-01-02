import { Card } from "@/components/ui/card"
import { Avatar } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"
import type { RankingEntry } from "@/api/generated/models"

export type { RankingEntry }

type RankingTableProps = {
  entries: RankingEntry[]
  currentUserId?: string
}

const podiumStyles: Record<number, { text: string; ring: string }> = {
  1: {
    text: "text-amber-600 dark:text-amber-400",
    ring: "ring-amber-500 dark:ring-amber-400",
  },
  2: {
    text: "text-slate-500 dark:text-slate-300",
    ring: "ring-slate-400 dark:ring-slate-300",
  },
  3: {
    text: "text-orange-800 dark:text-orange-400",
    ring: "ring-orange-700 dark:ring-orange-400",
  },
}

export const RankingTable = ({ entries, currentUserId }: RankingTableProps) => {
  return (
    <div className="flex flex-col gap-2">
      {entries.map((entry) => {
        const isCurrentUser = entry.userId === currentUserId
        const podium = podiumStyles[entry.rank]

        return (
          <Card
            key={entry.userId}
            className={`p-3 ${isCurrentUser ? "border-2 border-primary bg-primary-light/30" : ""}`}
          >
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "min-w-7 flex-shrink-0 text-center text-xl font-bold tabular-nums",
                  podium?.text ?? "text-text-secondary"
                )}
              >
                <span className="sr-only">Rank </span>
                {entry.rank}
              </span>

              {/* User info */}
              <div className="flex items-center gap-2.5 flex-1 min-w-0">
                <Avatar
                  src={entry.image}
                  name={entry.displayName}
                  size="md"
                  className={
                    podium &&
                    cn("ring-2 ring-offset-2 ring-offset-surface", podium.ring)
                  }
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">
                    {entry.displayName}
                    {isCurrentUser && (
                      <span className="text-text-secondary font-normal">
                        {" "}
                        (You)
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-text-secondary">
                    {entry.totalPredictions} prediction
                    {entry.totalPredictions !== 1 ? "s" : ""}
                  </p>
                </div>
              </div>

              {/* Stats */}
              <div className="flex gap-4 flex-shrink-0">
                <div className="text-center">
                  <p className="font-bold text-primary">{entry.totalPoints}</p>
                  <p className="text-xs text-text-secondary">pts</p>
                </div>
                <div className="text-center">
                  <p className="font-bold text-success">
                    {entry.correctnessPercentage}%
                  </p>
                  <p className="text-xs text-text-secondary">correct</p>
                </div>
              </div>
            </div>

            {/* Detailed stats */}
            <div className="mt-2 pt-2 border-t border-border flex gap-4">
              <p className="text-xs text-text-secondary">
                Correct: {entry.correctPredictions}
              </p>
              <p className="text-xs text-text-secondary">
                Exact: {entry.exactPredictions}
              </p>
            </div>
          </Card>
        )
      })}
    </div>
  )
}
