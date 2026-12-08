import { useNavigate } from 'react-router'

/**
 * Tells RootLayout whether the current POP came from «←» (it slides) or from the system (it does
 * not). Decided on `popstate`, not on render: a lazy route can render much later.
 */
export const backNav = { at: Number.NEGATIVE_INFINITY, arrow: false }

// Registered on import, so before the router's own listener.
window.addEventListener('popstate', () => {
  backNav.arrow = performance.now() - backNav.at < 500
  // Spent: a system back or forward right after «←» must not slide.
  backNav.at = Number.NEGATIVE_INFINITY
})

/**
 * «Назад» as the system does it: one step back in history if the app has a previous entry
 * (React Router keeps its index in `history.state.idx`), otherwise to `fallback` without
 * adding an entry.
 */
export function useBack(fallback: string): () => void {
  const navigate = useNavigate()
  return () => {
    if (window.history.state?.idx > 0) {
      backNav.at = performance.now()
      navigate(-1)
    } else navigate(fallback, { replace: true })
  }
}
