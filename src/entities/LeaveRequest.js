import { createEntity } from "@/lib/entityFactory";
import { leaveWrite, leaveRead } from "@/lib/timesheets";
export const LeaveRequest = createEntity("leave_requests", { beforeWrite: leaveWrite, afterRead: leaveRead });
