import { after } from "next/server";
/** Work that may finish after the answer is sent. The hosting keeps the function awake for it, which a bare promise does not guarantee. Outside a request (scripts, tests) it simply runs. */
export function later(label: string, work: () => Promise<unknown>) {
  const run = () => work().catch((e) => console.error(label, (e as Error).message));
  try { after(run); } catch { void run(); }
}
