import React from "react";

export const PARTNER_SUCCESS_ERROR_FALLBACK =
  "Partner Success is temporarily unavailable. Existing introducer administration remains available.";

export default class PartnerSuccessErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return React.createElement(
        "div",
        {
          className: "psi-error-fallback",
          role: "alert",
          "aria-live": "polite",
        },
        PARTNER_SUCCESS_ERROR_FALLBACK,
      );
    }

    return this.props.children;
  }
}
