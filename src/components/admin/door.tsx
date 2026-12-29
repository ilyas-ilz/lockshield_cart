import Image from "next/image";
import Link from "next/link";
import { Store } from "lucide-react";
/** Twenty photos from our own shop, in four columns. The second word is the colour of the tile. */
const WALL = [
  [["call-point", "peach"], ["light", "sky"], ["valve", "sand"], ["panel", "grey"], ["hose", "peach"]],
  [["smoke", "sky"], ["exit", "mint"], ["strobe", "grey"], ["gate", "sand"], ["battery", "lilac"]],
  [["blanket", "grey"], ["heat", "lilac"], ["key", "sand"], ["sounder", "peach"], ["door", "sky"]],
  [["exit-sign", "mint"], ["union", "peach"], ["small-panel", "sky"], ["siren", "sand"], ["joint", "grey"]],
] as const;
const TINT = { peach: "bg-peach", sky: "bg-sky", sand: "bg-sand", mint: "bg-mint", lilac: "bg-lilac", grey: "bg-grey" } as const;
/* eslint-disable @next/next/no-img-element */
const Tile = ({ t: [name, tint] }: { t: readonly [string, keyof typeof TINT] }) => <div className={`relative aspect-square rounded-[1.25rem] lg:rounded-[1.5rem] ${TINT[tint]}`}><img src={`/door/${name}.webp`} alt="" width={400} height={400} decoding="async" className="absolute inset-[13%] h-[74%] w-[74%] object-contain mix-blend-multiply" /></div>;
/** The frame of the sign-in pages: the form, and a wall of our own products that fills whatever room is left on any screen. */
export const Door = ({ children }: { children: React.ReactNode }) => <main className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[minmax(27rem,5fr)_7fr]">
  <div aria-hidden className="relative min-h-32 flex-1 lg:order-2"><div className="absolute inset-2.5 bottom-0 grid grid-cols-3 gap-2.5 overflow-hidden rounded-[1.25rem] sm:grid-cols-4 lg:inset-3 lg:left-0 lg:grid-cols-3 lg:gap-3 lg:rounded-[1.5rem] min-[94rem]:grid-cols-4">{WALL.map((c, i) => <div key={i} className={`door-col flex flex-col gap-2.5 lg:gap-3 ${i % 2 ? "-mt-[45%]" : "-mt-[12%]"} ${i === 3 ? "max-sm:hidden lg:max-[94rem]:hidden" : ""}`} style={{ "--i": i } as React.CSSProperties}>{[...c, ...c].map((t, k) => <Tile key={k} t={t} />)}</div>)}</div></div>
  <div className="relative isolate flex flex-col gap-3 overflow-hidden bg-[#fff0ed] p-3 max-lg:m-2.5 max-lg:rounded-[1.25rem] sm:p-6 lg:m-3 lg:justify-between lg:rounded-[1.5rem] lg:p-7">
    {/* Rings like the sound of an alarm. They spread out once. */}
    <svg aria-hidden viewBox="0 0 800 800" className="pointer-events-none absolute -bottom-[20rem] -left-[20rem] -z-10 size-[50rem] text-[#ffd3cc] lg:-bottom-[24rem] lg:-left-[24rem] lg:size-[64rem]">{[110, 190, 270, 350].map((r, i) => <circle key={r} cx="400" cy="400" r={r} fill="none" stroke="currentColor" strokeWidth="26" opacity={0.95 - i * 0.2} className="door-ring" style={{ "--i": i } as React.CSSProperties} />)}</svg>
    <div className="flex items-center justify-between gap-3 max-lg:px-1"><Image src="/logo.png" alt="Lock Shield Cart" width={170} height={45} priority className="-ml-[.95rem] h-11 w-auto lg:h-13" /><Link href="/" className="group inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-4 text-sm font-medium"><Store size={16} aria-hidden />Open the shop</Link></div>
    <div className="door-card mx-auto w-full max-w-[29rem] rounded-[1.25rem] bg-white p-5 shadow-[0_30px_60px_-30px_rgb(163_12_22/.35)] sm:p-8 lg:rounded-[1.75rem]">{children}</div>
    <p className="text-sm text-[#7a4640] max-lg:hidden">Only for the Lock Shield Cart team</p></div></main>;
