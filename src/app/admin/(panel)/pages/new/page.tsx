import { ActForm } from "@/components/admin/act";
import { Pad, Panel, Top } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import { newPage } from "@/server/actions/content";
import { pageRole } from "@/server/staff";
export const metadata = { title: "New page" };
export default async function NewPage() { await pageRole("catalogue"); return <><Top title="New page" sub="For example a landing page for one service or one offer." /><Panel className="max-w-xl pt-5.5"><Pad><ActForm action={newPage} className="grid gap-4"><Field name="title" label="Page name" required /><Field name="slug" label="Web address" optional hint="Empty: made from the name. Example: fire-pump-maintenance" /><button className="btn btn-red justify-self-start">Create page</button></ActForm></Pad></Panel></>; }
