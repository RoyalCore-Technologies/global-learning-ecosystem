'use client';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 px-4">
        <div className="max-w-md w-full text-center space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-8">
          <h1 className="text-xl font-bold">Application Error</h1>
          <p className="text-sm text-slate-400">
            Learnova encountered a critical rendering error. Please reload or retry.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Reload view
          </button>
        </div>
      </body>
    </html>
  );
}
