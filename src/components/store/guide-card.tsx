import Link from "@/components/link";
import type { ArticleCard } from "@/server/cached";
import { Pic } from "../ui/pic";
export const day = (d: string | Date) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dubai" });
export const GuideCard = ({ a, H = "h3" }: { a: ArticleCard; H?: "h2" | "h3" }) => <article className="tap lift flex h-full flex-col">{a.image && <div className="overflow-hidden rounded-card"><Pic k={a.image.key} alt="" sizes="(max-width: 767px) 92vw, 430px" className="aspect-[16/9] w-full object-cover" /></div>}<div className="flex flex-1 flex-col gap-1.5 pt-3"><H className="text-lg leading-tight font-semibold tracking-tight"><Link href={`/${a._id}/`} className="line-clamp-3">{a.title}</Link></H>{a.excerpt && <p className="line-clamp-2">{a.excerpt}</p>}<time dateTime={a.date} className="text-sm text-mut">{day(a.date)}</time></div></article>;
