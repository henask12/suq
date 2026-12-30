import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Store } from 'lucide-react'

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    const am = document.documentElement.lang === 'am'
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-ground px-6 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-brand text-white">
          <Store size={30} strokeWidth={2} aria-hidden />
        </span>
        <div>
          <h1 className="text-xl font-bold">{am ? 'ችግር ተፈጥሯል' : 'Something went wrong'}</h1>
          <p className="mt-1.5 text-sm text-muted">
            {am ? 'መተግበሪያውን እንደገና ይክፈቱ። መረጃዎ በዚህ ስልክ ላይ ተቀምጧል።' : 'Open the app again. Your records are still on this phone.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="h-12 rounded-[14px] bg-brand px-5 text-[15px] font-bold text-white"
        >
          {am ? 'እንደገና ጫን' : 'Reload'}
        </button>
      </div>
    )
  }
}
