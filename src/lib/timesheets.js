/**
 * Timesheet field helpers.
 *
 * The `timesheets` table's real columns are `user_email`, `work_date` and
 * `hours_worked` — NOT `user_id`, `date`, `hours`. Several call sites used the
 * latter set, which PostgREST rejects outright ("Could not find the 'date'
 * column of 'timesheets' in the schema cache"), so logging time failed every
 * time. `week_start` and `week_end` are additionally NOT NULL, so even a
 * single-day entry has to declare the week it belongs to.
 *
 * Everything that writes a timesheet should build its payload through
 * `timesheetPayload()` so the shape lives in exactly one place.
 */

/** Monday→Sunday bounds for the week containing `isoDate` (YYYY-MM-DD). */
export function weekBounds(isoDate) {
  const d = new Date(`${isoDate}T00:00:00`);
  const dow = (d.getDay() + 6) % 7; // Mon=0 … Sun=6
  const start = new Date(d);
  start.setDate(d.getDate() - dow);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const iso = (x) => x.toISOString().slice(0, 10);
  return { week_start: iso(start), week_end: iso(end) };
}

/**
 * Build a valid `timesheets` insert payload.
 *
 * @param {{ email: string, date: string, hours: number|string,
 *           notes?: string, status?: string }} input
 */
export function timesheetPayload({ email, date, hours, notes = "", status = "submitted" }) {
  const workDate = date || new Date().toISOString().slice(0, 10);
  return {
    user_email: email || "",
    work_date: workDate,
    hours_worked: Number(hours) || 0,
    ...weekBounds(workDate),
    status,
    notes,
  };
}

/**
 * Entity-level translation for `timesheets`, so callers that still speak the
 * Base44 shape (`date`, `hours`, `user_id` = email, `job_id`) keep working —
 * TimesheetForm via Recruiters, AI quick actions, and the Approvals/MyWork
 * screens that read `t.date` / `t.hours` / `t.user_id`.
 * Payloads already in DB shape (timesheetPayload) pass through untouched.
 *
 * @param {object} fields
 */
export function timesheetWrite(fields) {
  const out = { ...fields };
  if (out.date !== undefined) {
    if (!out.work_date) out.work_date = out.date;
    delete out.date;
  }
  if (out.hours !== undefined) {
    if (out.hours_worked === undefined) out.hours_worked = Number(out.hours) || 0;
    delete out.hours;
  }
  if (out.user_id !== undefined) {
    if (!out.user_email && typeof out.user_id === "string" && out.user_id.includes("@")) {
      out.user_email = out.user_id;
    }
    delete out.user_id;
  }
  if (out.job_id !== undefined) {
    // No job column on timesheets; keep the link rather than drop it.
    if (out.job_id) out.raw_data = { ...(out.raw_data || {}), job_id: out.job_id };
    delete out.job_id;
  }
  if (out.work_date && (!out.week_start || !out.week_end)) {
    Object.assign(out, { ...weekBounds(out.work_date), ...pick(out, ["week_start", "week_end"]) });
  }
  return out;
}

/** @param {object} row */
export function timesheetRead(row) {
  if (!row) return row;
  return {
    ...row,
    date: row.work_date ?? row.week_start,
    hours: row.hours_worked,
    user_id: row.user_email,
    job_id: row.raw_data?.job_id ?? null,
  };
}

/**
 * `leave_requests` uses `leave_type` and a uuid `user_id`; LeaveForm and the
 * Approvals screen use `type`, and older callers put the email in `user_id`
 * (a uuid column — Postgres rejects it). An email there is moved to
 * `created_by`, and `days_requested` is derived when missing.
 *
 * @param {object} fields
 */
export function leaveWrite(fields) {
  const out = { ...fields };
  if (out.type !== undefined) {
    if (!out.leave_type) out.leave_type = out.type;
    delete out.type;
  }
  if (typeof out.user_id === "string" && out.user_id.includes("@")) {
    if (!out.created_by) out.created_by = out.user_id;
    delete out.user_id;
  }
  if (out.start_date && out.days_requested === undefined) {
    const end = out.end_date || out.start_date;
    out.days_requested = Math.max(1, Math.round((new Date(end) - new Date(out.start_date)) / 86400000) + 1);
  }
  return out;
}

/** @param {object} row */
export function leaveRead(row) {
  if (!row) return row;
  return { ...row, type: row.leave_type };
}

function pick(obj, keys) {
  const o = {};
  for (const k of keys) if (obj[k]) o[k] = obj[k];
  return o;
}
