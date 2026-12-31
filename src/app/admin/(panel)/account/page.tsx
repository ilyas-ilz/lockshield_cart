import { headers } from "next/headers";
import Link from "@/components/link";
import { ActButton } from "@/components/admin/act";
import { TwoStepOff, TwoStepSetup } from "@/components/admin/two-step";
import { Chip, KV, Pad, Panel, Table, Top, Two, when } from "@/components/admin/ui";
import { ROLE_NAMES } from "@/core/crm";
import { signOutOthers } from "@/server/actions/session";
import { auth, devices, hasTwoStep } from "@/server/auth";
import { pageRole } from "@/server/staff";
export const metadata = { title: "My account" };
/** "Chrome on Mac", from what the browser says about itself. */
const deviceName = (ua: string) => { const app = /Edg/.test(ua) ? "Edge" : /OPR|Opera/.test(ua) ? "Opera" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "A browser", on = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : ""; return on ? `${app} on ${on}` : app; };
export default async function Account() {
  const s = await pageRole(), now = await auth.api.getSession({ headers: await headers() }), [two, list] = await Promise.all([hasTwoStep(s.id), devices(s.id, now?.session.token ?? "")]);
  return <><Top title="My account" sub="How you sign in, and where you are signed in." /><Two side={<><Panel title="About you"><Pad><KV items={[["Name", s.name], ["Signs in with", s.email], ["Roles", s.roles.map((r) => ROLE_NAMES[r]).join(", ")]]} /><p className="mt-3 text-sm text-mut">An admin can change these under Staff.</p></Pad></Panel>
      <Panel title="Password"><Pad><p className="mb-3">After a change you sign in again on every device.</p><Link href="/admin/password/" className="btn btn-soft">Change password</Link></Pad></Panel></>}>
      <Panel title="Phone code when signing in" more={<Chip t={two ? "On" : "Off"} k={two ? "g" : "a"} />}><Pad>{two ? <TwoStepOff /> : <TwoStepSetup />}</Pad></Panel>
      <Panel title="Where you are signed in" more={list.length > 1 && <ActButton action={signOutOthers} ask={{ title: "Sign out the other devices?", text: "They need the password again. This device stays signed in.", yes: "Sign them out" }} className="inline-flex min-h-9 items-center font-semibold text-blue hover:underline">Sign out others</ActButton>}><Table cols={[{ h: "Device" }, { h: "Last used", side: true }]} rows={list.map((d) => ({ key: d.id, cells: [<span key="a" className="font-medium">{deviceName(d.agent)}{d.here && <span className="font-normal text-mut">, this device</span>}</span>, when(d.at)] }))} /></Panel></Two></>;
}
