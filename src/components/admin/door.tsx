import Image from "next/image";
import Link from "@/components/link";
import "@/app/admin/admin.css";
/** Twenty photos from our own shop, in four columns. The second word is the colour of the tile. */
const WALL = [
  [["call-point", "peach"], ["light", "sky"], ["valve", "sand"], ["panel", "grey"], ["hose", "peach"]],
  [["smoke", "sky"], ["exit", "mint"], ["strobe", "grey"], ["gate", "sand"], ["battery", "lilac"]],
  [["blanket", "grey"], ["heat", "lilac"], ["key", "sand"], ["sounder", "peach"], ["door", "sky"]],
  [["exit-sign", "mint"], ["union", "peach"], ["small-panel", "sky"], ["siren", "sand"], ["joint", "grey"]],
] as const;
const TINT = { peach: "bg-peach", sky: "bg-sky", sand: "bg-sand", mint: "bg-mint", lilac: "bg-lilac", grey: "bg-grey" } as const;
/* eslint-disable @next/next/no-img-element */
const Tile = ({ t: [name, tint] }: { t: readonly [string, keyof typeof TINT] }) => <div className={`relative aspect-square rounded-lg ${TINT[tint]}`}><img src={`/door/${name}.webp`} alt="" width={400} height={400} decoding="async" className="absolute inset-[13%] h-[74%] w-[74%] object-contain mix-blend-multiply" /></div>;
/** The frame of the sign-in pages: the form, and a wall of our own products that fills whatever room is left on any screen. */
export const Door = ({ children }: { children: React.ReactNode }) => <main className="adm flex min-h-dvh flex-col lg:grid lg:grid-cols-[minmax(27rem,2fr)_3fr]">
  <div className="flex flex-col gap-8 bg-white p-5 sm:p-8 lg:justify-between lg:border-r lg:border-line lg:p-10">
    <div className="flex items-center justify-between gap-3"><Image src="/logo.png" alt="Lock Shield Cart" width={170} height={45} priority className="-ml-3 h-11 w-auto" /><Link href="/" className="inline-flex min-h-11 items-center font-semibold text-blue hover:underline">Open the shop</Link></div>
    <div className="mx-auto w-full max-w-[25rem]">{children}</div>
    <p className="text-sm text-mut">Only for the Lock Shield Cart team</p></div>
  <div aria-hidden className="relative min-h-40 flex-1"><div className="absolute inset-0 grid grid-cols-3 gap-2.5 overflow-hidden p-2.5 sm:grid-cols-4 lg:grid-cols-3 lg:gap-3 lg:p-3 min-[94rem]:grid-cols-4">{WALL.map((c, i) => <div key={i} className={`door-col flex flex-col gap-2.5 lg:gap-3 ${i % 2 ? "-mt-[45%]" : "-mt-[12%]"} ${i === 3 ? "max-sm:hidden lg:max-[94rem]:hidden" : ""}`} style={{ "--i": i } as React.CSSProperties}>{[...c, ...c].map((t, k) => <Tile key={k} t={t} />)}</div>)}</div></div></main>;
