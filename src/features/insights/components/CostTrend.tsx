import { useQuery } from '@tanstack/react-query'

import { ChartFrame, CostTrendChart } from '@/components/charts'
import { ErrorState } from '@/components/feedback'
import { Skeleton } from '@/shared/ui/skeleton'

import { costHistoryQuery } from '../api/queries'

/** "Cost by version": the saved estimate of the last 20 versions as one line. */
export function CostTrend({ architectureId }: { architectureId: string }) {
  const history = useQuery(costHistoryQuery(architectureId))
  return (
    <ChartFrame title="Cost by version" caption="Saved monthly estimate of the last 20 versions">
      {history.isError ? (
        <ErrorState compact error={history.error} onRetry={() => void history.refetch()} />
      ) : history.isPending ? (
        <Skeleton className="h-[200px] w-full" />
      ) : (
        <CostTrendChart
          currency={history.data.currency}
          points={history.data.data.map((p) => ({
            seq: p.seq,
            label: p.label,
            cents: p.totalCents ?? null,
          }))}
        />
      )}
    </ChartFrame>
  )
}
