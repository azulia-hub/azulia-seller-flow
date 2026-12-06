import { Component, type ErrorInfo, type ReactNode } from 'react'
import { resetActiveAnalysisView } from '../adapters/browser/activeReportStore'

export class AppErrorBoundary extends Component<{ readonly children: ReactNode }, { readonly failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('Azulia Seller Flow could not render safely.', error, info) }
  render() {
    if (!this.state.failed) return this.props.children
    return <main className="fatal-error"><div><img src={`${import.meta.env.BASE_URL}brand/azulia-logo.webp`} alt="Azulia" width="96" height="96" /><h1>Azulia Seller Flow needs to restart</h1><p>Reload the app, or reopen the active report with a seven-day date filter. Your saved reports and product costs are safe.</p><button className="primary" onClick={() => window.location.reload()}>Reload Azulia Seller Flow</button><button className="secondary" onClick={() => { resetActiveAnalysisView(); window.location.reload() }}>Reopen with last 7 days</button></div></main>
  }
}
