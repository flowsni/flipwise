import { useEffect, useState } from 'react'
import { t } from '@/i18n/ru'
import { elapsedMs, type MatchRound } from './matchEngine'

export function MatchClock({ round }: { round: MatchRound }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const refresh = () => setNow(Date.now())
    const id = window.setInterval(refresh, 100)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return (
    <span role="timer" aria-label={t.match.timer} className="font-bold tabular-nums">
      {t.match.seconds(elapsedMs(round, now))}
    </span>
  )
}
