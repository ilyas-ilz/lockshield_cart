import Script from "next/script";
/** Google Analytics 4 for the public shop only. Renders nothing until NEXT_PUBLIC_GA_ID (a G-… measurement ID) is set on the server, so local and test copies stay out of the live reports. Lead events are sent from track.tsx. */
export function Analytics({ gaId }: { gaId?: string }) {
  if (!gaId || !/^G-[A-Za-z0-9]+$/.test(gaId)) return null;
  return <><Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" /><Script id="ga-init" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${gaId}',/^\\/(order|quote)\\//.test(location.pathname)?{page_location:location.origin+'/'+location.pathname.split('/')[1]+'/',page_path:'/'+location.pathname.split('/')[1]+'/'}:{})`}</Script></>;
}
