import NextLink from "next/link";
/** Every link of the shop and the staff area. A page is only asked for when someone presses its link: by itself, Next.js would ask for every link on the screen, up to 80 pages for one visit. */
export default function Link(p: React.ComponentProps<typeof NextLink>) { return <NextLink prefetch={false} {...p} />; }
