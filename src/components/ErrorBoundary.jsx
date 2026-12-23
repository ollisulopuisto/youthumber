import { Component } from 'react'
import { buttonText } from '../modules/commands/buttonText'

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo)
  }

  handleReload = () => {
    window.location.reload()
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-surface-app flex items-center justify-center p-8">
          <div className="max-w-md w-full bg-surface-raised rounded-md p-6 text-center">
            <h1 className="text-lg font-semibold text-ink mb-2">
              Something went wrong
            </h1>
            <p className="text-ink-secondary mb-4 text-md">
              An unexpected error occurred. Your saved projects are safe.
            </p>
            {this.state.error && (
              <details className="mb-4 text-left">
                <summary className="text-sm text-ink-tertiary cursor-pointer hover:text-ink-secondary">
                  Error details
                </summary>
                <pre className="mt-2 p-2 bg-surface-sunken rounded-sm text-sm text-danger-text overflow-auto max-h-32">
                  {this.state.error.toString()}
                </pre>
              </details>
            )}
            <div className="flex gap-2 justify-center">
              <button
                onClick={this.handleReset}
                className="px-4 py-2 bg-surface-active text-ink rounded-sm text-md hover:bg-surface-active transition-colors"
              >
                {buttonText('Try again')}
              </button>
              <button
                onClick={this.handleReload}
                className="px-4 py-2 bg-accent-fill hover:bg-accent-fill-hover text-on-accent font-semibold rounded-sm text-md transition-colors"
              >
                {buttonText('Reload app')}
              </button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

export default ErrorBoundary
