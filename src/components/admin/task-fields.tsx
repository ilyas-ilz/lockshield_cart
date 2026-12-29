import type { StaffRow } from "@/server/repos/people";
import { isoDay } from "./ui";
import { DueFields } from "@/components/ui/date-field";
import { SelectField } from "@/components/ui/select";
export const TaskFields = ({ staff, assigneeId, dueAt }: { staff: StaffRow[]; assigneeId: string; dueAt: Date | null }) => <><SelectField label="Who does it" name="assigneeId" defaultValue={assigneeId} options={staff.map((x) => ({ v: x.id, l: x.name, note: x.off ? "On leave" : undefined }))} /><div className="grid grid-cols-[1.4fr_1fr] gap-2.5"><DueFields dateLabel="Due date" defaultDate={isoDay(dueAt)} defaultTime={dueAt ? new Date(dueAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" }) : "17:00"} /></div></>;
