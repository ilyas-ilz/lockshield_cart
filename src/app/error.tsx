"use client";
/** Shown when a page fails. It uses no saved data, so it works even when the database does not. */
export default function PageError({ reset }: { error: Error; reset: () => void }) {
  return <main className="wrap flex min-h-dvh flex-col py-3"><title>This page did not load | Lock Shield Cart</title><div className="flex flex-1 flex-col items-start justify-center gap-5 rounded-big bg-peach p-6 lg:p-10"><h1 className="h-page">This page did not load</h1><p className="max-w-[44ch] text-lg">The problem is on our side. Try again in a moment.</p><div className="flex flex-wrap gap-2.5"><button type="button" onClick={reset} className="btn btn-red">Try again</button><a href="/" className="btn btn-white">Go to the home page</a></div></div></main>;
}
