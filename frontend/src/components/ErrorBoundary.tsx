import { Component, type ErrorInfo, type ReactNode } from 'react'

interface State {
  failed: boolean
}

export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Map shell crashed', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" style={{ padding: 24 }}>
        <p>Something went wrong loading the map.</p>
        <button onClick={() => location.reload()}>Reload</button>
      </div>
    )
  }
}
