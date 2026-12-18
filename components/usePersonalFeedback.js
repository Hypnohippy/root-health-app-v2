"use client";

import { useEffect, useRef, useState } from "react";

export default function usePersonalFeedback() {
  const [notice, setNotice] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    if (notice) ref.current?.scrollIntoView({ block: "nearest" });
  }, [notice]);

  return {
    clear: () => setNotice(null),
    error: text => setNotice({ text, error: true }),
    success: text => setNotice({ text, error: false }),
    notice: notice && (
      <p ref={ref} role={notice.error ? "alert" : "status"} aria-atomic="true"
        style={{ position: "relative", zIndex: 2, scrollMarginTop: 112, maxWidth: 620,
          margin: "12px auto", padding: "14px 20px", borderRadius: 20, lineHeight: 1.6,
          background: notice.error ? "#fff5e9" : "#eef6ec",
          color: notice.error ? "#793d22" : "#224534", border: "1px solid currentColor" }}>
        {notice.text}
      </p>
    ),
  };
}
