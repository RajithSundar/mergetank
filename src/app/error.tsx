"use client";

import Link from "next/link";
import { RefreshCw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <div className="surface-card max-w-md p-6">
        <p
          className="font-pixel-head text-xs"
          style={{ color: "var(--accent-coral)" }}
        >
          TANK DISTURBANCE
        </p>
        <h1
          className="font-display mt-3 text-2xl font-bold"
          style={{ color: "var(--ink-primary)" }}
        >
          Something went wrong
        </h1>
        <p
          className="mt-2 text-sm leading-relaxed"
          style={{ color: "var(--ink-secondary)" }}
        >
          {error.message || "We hit an unexpected snag loading this page."}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="btn-press btn-primary inline-flex items-center gap-2 px-4 py-2 text-sm font-bold cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            Try again
          </button>
          <Link
            href="/"
            className="btn-press btn-secondary px-4 py-2 text-sm font-semibold"
          >
            Back to tank
          </Link>
        </div>
      </div>
    </div>
  );
}
