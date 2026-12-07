import { Component, type ReactNode } from 'react'
import { Page, Empty, Button } from '../components/ui'

export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error) {
    console.error(error)
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <Page>
        <Empty title="Something went wrong">
          <p style={{ marginBottom: 20 }}>Your data is safe. Try going back or reloading.</p>
          <Button onClick={() => location.reload()}>Reload</Button>
        </Empty>
      </Page>
    )
  }
}
