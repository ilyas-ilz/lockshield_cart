import StoreLayout from "./(store)/layout";
import { NotHere } from "@/components/store/not-here";
export const metadata = { title: "Page not found | Lock Shield Cart", robots: { index: false } };
/** For addresses that match nothing at all, so no layout is around it yet. */
export default function NotFound() { return <StoreLayout><NotHere /></StoreLayout>; }
