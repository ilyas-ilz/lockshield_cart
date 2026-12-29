"use client";
import { useState } from "react";
import type { Image } from "@/server/types";
import { Pic } from "../ui/pic";
export function Gallery({ images, name }: { images: Image[]; name: string }) {
  const [i, setI] = useState(0), [zoom, setZoom] = useState(false), m = images[i];
  const go = (n: number) => { setI((n + images.length) % images.length); setZoom(false); };
  return <div data-gallery className="flex flex-col gap-2" onKeyDown={(e) => { if (images.length < 2) return; if (e.key === "ArrowRight") { e.preventDefault(); go(i + 1); } if (e.key === "ArrowLeft") { e.preventDefault(); go(i - 1); } }}><div className="grid min-h-52 place-items-center overflow-hidden rounded-card bg-soft p-3 lg:aspect-[4/3] lg:min-h-0 lg:p-4">{m ? <button type="button" onClick={() => setZoom(!zoom)} aria-pressed={zoom} aria-label={zoom ? "Zoom out" : "Zoom in"} className={`press ${zoom ? "cursor-zoom-out" : "cursor-zoom-in"}`}><span key={i} className={`block transition-transform duration-300 ${i ? "pop" : ""} ${zoom ? "scale-[1.6]" : ""}`}><Pic k={m.key} alt={m.alt || name} first sizes="(max-width: 1023px) 88vw, 700px" className="h-48 w-auto max-w-full object-contain mix-blend-multiply sm:h-64 lg:h-auto lg:max-h-[19.5rem]"  /></span></button> : <p className="text-mut">No photo yet. We can send one on WhatsApp.</p>}</div>
    {images.length > 1 && <div className="no-bar flex gap-1.5 overflow-x-auto" role="group" aria-label="Photos">{images.map((x, n) => <button key={x.key + n} type="button" onClick={() => go(n)} aria-pressed={n === i} aria-label={`Photo ${n + 1} of ${images.length}`} className={`press size-16 shrink-0 rounded-xl bg-soft p-1.5 hover:bg-grey ${n === i ? "ring-2 ring-red ring-inset" : ""}`}><Pic k={x.key} alt="" sizes="72px" className="size-full object-contain mix-blend-multiply" /></button>)}</div>}</div>;
}
