import { Component } from "react";

import {
  AlertTriangle,
  RefreshCw,
  Home,
} from "lucide-react";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);

    this.state = {
      hasError: false,
    };
  }

  // Display fallback UI when rendering fails

  static getDerivedStateFromError() {
    return {
      hasError: true,
    };
  }

  // Log error details during development

  componentDidCatch(error, errorInfo) {
    if (import.meta.env.DEV) {
      console.error(
        "Application error:",
        error
      );

      console.error(
        "Component details:",
        errorInfo.componentStack
      );
    }
  }

  // Try rendering the application again

  handleRetry = () => {
    this.setState({
      hasError: false,
    });
  };

  // Return to homepage

  handleHome = () => {
    window.location.assign("/");
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="
            min-h-screen bg-app
            flex items-center justify-center
            px-5 py-10
          "
        >
          <div
            role="alert"
            className="
              app-card w-full max-w-md
              text-center p-8
              animate-fade-in
            "
          >
            <div
              className="
                mx-auto mb-6
                flex items-center justify-center
                h-16 w-16 rounded-2xl
                bg-red-500/10
              "
            >
              <AlertTriangle
                size={34}
                className="text-red-500"
                aria-hidden="true"
              />
            </div>

            <h1
              className="
                text-2xl font-bold
                text-main mb-3
              "
            >
              Something went wrong
            </h1>

            <p
              className="
                text-secondary
                text-sm leading-relaxed
                mb-7
              "
            >
              We couldn't load this page.
              Please try again to continue
              following the match.
            </p>

            <div
              className="
                flex flex-col
                sm:flex-row gap-3
              "
            >
              <button
                type="button"
                onClick={this.handleRetry}
                className="btn-primary flex-1"
              >
                <RefreshCw
                  size={18}
                  aria-hidden="true"
                />

                Try Again
              </button>

              <button
                type="button"
                onClick={this.handleHome}
                className="btn-secondary flex-1"
              >
                <Home
                  size={18}
                  aria-hidden="true"
                />

                Go Home
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;