// The timesheet/leave screens speak Base44 field names; the tables don't.
import { describe, it, expect } from "vitest";
import { timesheetWrite, timesheetRead, leaveWrite, leaveRead } from "@/lib/timesheets";

describe("timesheetWrite", () => {
  it("maps the form shape onto real columns and derives the week", () => {
    const out = timesheetWrite({ date: "2026-12-16", hours: "6", user_id: "a@x.com", job_id: "j1", status: "submitted" });
    expect(out).toMatchObject({
      work_date: "2026-12-16", hours_worked: 6, user_email: "a@x.com",
      week_start: "2026-12-14", week_end: "2026-12-20", raw_data: { job_id: "j1" },
    });
    for (const k of ["date", "hours", "user_id", "job_id"]) expect(out).not.toHaveProperty(k);
  });

  it("leaves a DB-shaped payload alone", () => {
    const p = { user_email: "a@x.com", work_date: "2026-12-16", hours_worked: 8, week_start: "2026-12-14", week_end: "2026-12-20" };
    expect(timesheetWrite(p)).toEqual(p);
  });

  it("reads back the aliases the screens use", () => {
    expect(timesheetRead({ work_date: "2026-12-16", hours_worked: 8, user_email: "a@x.com", raw_data: { job_id: "j1" } }))
      .toMatchObject({ date: "2026-12-16", hours: 8, user_id: "a@x.com", job_id: "j1" });
  });
});

describe("leaveWrite / leaveRead", () => {
  it("maps type, moves an email out of the uuid user_id, counts days", () => {
    const out = leaveWrite({ type: "vacation", user_id: "a@x.com", start_date: "2026-12-20", end_date: "2026-12-24" });
    expect(out).toMatchObject({ leave_type: "vacation", created_by: "a@x.com", days_requested: 5 });
    expect(out).not.toHaveProperty("type");
    expect(out).not.toHaveProperty("user_id");
  });

  it("keeps a real uuid user_id", () => {
    expect(leaveWrite({ user_id: "0b6c…-uuid", start_date: "2026-12-20" }).user_id).toBe("0b6c…-uuid");
  });

  it("reads leave_type back as type", () => {
    expect(leaveRead({ leave_type: "sick" }).type).toBe("sick");
  });
});
