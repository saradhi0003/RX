import { createEntity } from "@/lib/entityFactory";
import { timesheetWrite, timesheetRead } from "@/lib/timesheets";
export const Timesheet = createEntity("timesheets", { beforeWrite: timesheetWrite, afterRead: timesheetRead });
