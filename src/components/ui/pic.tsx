import { imageSet, imageUrl } from "@/core/media-url";
/** One stored picture in three sizes. `first` is for the main picture near the top of the page. */
export function Pic({ k, alt, sizes, className, first }: { k: string; alt: string; sizes: string; className?: string; first?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={imageUrl(k, 640)} srcSet={imageSet(k)} sizes={sizes} alt={alt} className={className} loading={first ? "eager" : "lazy"} fetchPriority={first ? "high" : undefined} decoding="async" />;
}
