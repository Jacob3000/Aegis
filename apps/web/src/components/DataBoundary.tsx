'use client';

import { Component, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  failed: boolean;
}

/**
 * Explicit failure state (AEG-NFR-006): a failed data query must never
 * render as an empty or healthy workspace.
 */
export default class DataBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          className="rounded-lg border border-red-200 bg-red-50 p-5"
          role="alert"
        >
          <h2 className="text-sm font-semibold text-red-800">Data unavailable</h2>
          <p className="mt-1 text-sm text-red-700">
            Workspace data could not be loaded. Nothing is being shown as healthy while the
            connection is failing.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ failed: false })}
            className="mt-3 rounded-md border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-800 hover:bg-red-100"
          >
            Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
