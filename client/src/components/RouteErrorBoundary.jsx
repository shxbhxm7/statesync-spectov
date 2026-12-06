import { Component } from "react";

export default class RouteErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error("StateSync page failed", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="route-recovery" role="alert">
        <h1>This page could not load</h1>
        <p>Previously captured local sessions have not been deleted. Recent edits that had not finished capturing may be unavailable.</p>
        <p>Return to your workspace or reload if the problem persists.</p>
        <div className="route-recovery-actions">
          <button type="button" className="primary-button" onClick={this.props.onHome}>Return to workspace</button>
          <button type="button" className="secondary-button" onClick={() => window.location.reload()}>Reload application</button>
        </div>
      </section>
    );
  }
}
