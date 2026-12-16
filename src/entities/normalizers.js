/**
 * Write normalisers for `createEntity(..., { beforeWrite })`.
 *
 * WHY THIS EXISTS
 * `candidates`, `consultants` and `recruiters` all carry `full_name NOT NULL`
 * with no default and no database trigger to populate it — but every form in
 * the app collects `first_name` and `last_name` instead. So each insert was
 * rejected by Postgres with a not-null violation, which is why "save" appeared
 * to do nothing and the dialog never closed.
 *
 * Deriving it here rather than in the form means CSV import, paste-to-add, the
 * public careers form, AI quick actions and the bulk resume upload are all
 * fixed by the same change.
 */

/** Trim and collapse whitespace; "" becomes undefined so we never write blanks. */
const clean = (v) => {
  const s = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : v;
  return s || undefined;
};

/**
 * `tasks.status` speaks two vocabularies. The database CHECK allows
 *   todo | in_progress | done | cancelled
 * while every screen in the app writes and filters on
 *   pending | in_progress | completed | cancelled
 *
 * Two symptoms came from that single mismatch:
 *   1. Creating a task failed — TaskForm defaults to "pending", which the CHECK
 *      rejects outright.
 *   2. Existing tasks were invisible. All 66 rows are stored as todo/done, so
 *      the Dashboard's `["pending","in_progress"].includes(status)` matched
 *      nothing and it reported "All caught up!".
 *
 * Translating in both directions fixes both without touching 4 screens, and
 * without a migration (which here would have to be applied by hand).
 *
 * The cleaner end state is one vocabulary — either widen the CHECK or migrate
 * the rows — at which point these two functions become identity and can go.
 */
const TASK_TO_DB = { pending: "todo", completed: "done" };
const TASK_TO_APP = { todo: "pending", done: "completed" };

/** @param {object} fields */
export function taskWrite(fields) {
  const out = { ...fields };
  if (out.status && TASK_TO_DB[out.status]) out.status = TASK_TO_DB[out.status];
  return out;
}

/** @param {object} row */
export function taskRead(row) {
  if (!row?.status || !TASK_TO_APP[row.status]) return row;
  return { ...row, status: TASK_TO_APP[row.status] };
}

/**
 * `expenses` carries BOTH `title` (NOT NULL) and `name` (nullable) — a leftover
 * from an earlier schema. ExpenseForm only ever writes `name`, so `title` came
 * through NULL and Postgres rejected every expense the same way it rejected
 * candidates. Mirror the two so either column can be read.
 *
 * @param {object} fields
 * @returns {object}
 */
export function withExpenseTitle(fields) {
  const out = { ...fields };
  const title = clean(out.title);
  const name = clean(out.name);

  if (!title && name) out.title = name;
  else if (title && !name) out.name = title;

  return out;
}

/**
 * Keep `full_name` consistent with `first_name` / `last_name`.
 *
 * On update the payload is often partial (just a status change), so this only
 * touches `full_name` when the write actually carries a name — otherwise a
 * routine edit would blank a column the database refuses to have empty.
 *
 * @param {object} fields
 * @returns {object}
 */
export function withFullName(fields) {
  const out = { ...fields };
  const first = clean(out.first_name);
  const last = clean(out.last_name);
  const explicit = clean(out.full_name);

  if (explicit) {
    out.full_name = explicit;
    // Backfill the split fields when only a whole name was supplied (the AI
    // parsers and some imports do this), so list views still render.
    if (!first && !last) {
      const parts = explicit.split(" ");
      out.first_name = parts[0];
      if (parts.length > 1) out.last_name = parts.slice(1).join(" ");
    }
    return out;
  }

  const derived = [first, last].filter(Boolean).join(" ");
  if (derived) out.full_name = derived;
  else delete out.full_name;   // partial update with no name — leave it alone

  return out;
}

/**
 * `inbound_emails`: the manual "add an email" flow on the Email Inbox page was
 * written against an older schema. Its fields differ from the table's, and its
 * status words fall outside the CHECK (pending | processed | failed | ignored),
 * so every step of it was rejected by Postgres.
 *
 *   body → body_text            received_date → received_at
 *   processed:true → processed_at
 *   created_job_id / created_candidate_id → resulting_entity_type + _id
 *   processing_notes → error_message (failures only; the link is the record)
 *   status "completed" → "processed", "processing" → "pending"
 *   response_sent, match_score: no columns, dropped.
 *
 * New rows made by hand are marked ingest_channel "manual".
 *
 * @param {object} fields
 * @param {"create"|"update"} [op]
 */
export function inboundEmailWrite(fields, op) {
  const out = { ...fields };
  if ("body" in out) { if (out.body_text === undefined) out.body_text = out.body; delete out.body; }
  if ("received_date" in out) { if (out.received_at === undefined) out.received_at = out.received_date; delete out.received_date; }
  if ("processed" in out) { if (out.processed === true && !out.processed_at) out.processed_at = new Date().toISOString(); delete out.processed; }
  if (out.created_job_id) { out.resulting_entity_type = "job"; out.resulting_entity_id = out.created_job_id; }
  if (out.created_candidate_id) { out.resulting_entity_type = "candidate"; out.resulting_entity_id = out.created_candidate_id; }
  delete out.created_job_id;
  delete out.created_candidate_id;
  if ("processing_notes" in out) {
    if (out.processing_status === "failed" && out.error_message === undefined) out.error_message = out.processing_notes;
    delete out.processing_notes;
  }
  delete out.response_sent;
  delete out.match_score;
  const STATUS = { completed: "processed", processing: "pending" };
  if (STATUS[out.processing_status]) out.processing_status = STATUS[out.processing_status];
  if (op === "create" && !out.ingest_channel) out.ingest_channel = "manual";
  return out;
}

/** `companies` has no `type` column; keep the value in raw_data rather than lose it. @param {object} fields */
export function companyWrite(fields) {
  const out = { ...fields };
  if ("type" in out) {
    if (out.type) out.raw_data = { ...(out.raw_data || {}), type: out.type };
    delete out.type;
  }
  return out;
}

/** `automation_rules` counts runs in run_count / last_run_at. @param {object} fields */
export function automationRuleWrite(fields) {
  const out = { ...fields };
  if ("trigger_count" in out) { if (out.run_count === undefined) out.run_count = out.trigger_count; delete out.trigger_count; }
  if ("last_triggered" in out) { if (out.last_run_at === undefined) out.last_run_at = out.last_triggered; delete out.last_triggered; }
  return out;
}

/**
 * Best-effort analytics the UI tries to write (playbook use counters, matching
 * metrics) to columns that don't exist. Dropping them keeps the user's real
 * action from failing over a counter.
 *
 * @param {string[]} keys
 * @returns {(fields: object) => object}
 */
export function dropFields(keys) {
  return (fields) => {
    const out = { ...fields };
    for (const k of keys) delete out[k];
    return out;
  };
}

/**
 * `form_submissions` columns are name/email/phone/message/metadata/form_type.
 * The public Contact form sends { page_slug, form_id, data: {…} }.
 *
 * @param {object} fields
 */
export function formSubmissionWrite(fields) {
  const out = { ...fields };
  const FORM_TYPES = ["contact", "career", "demo", "general"];
  if (out.data && typeof out.data === "object") {
    const { name, email, phone, message, ...extra } = out.data;
    if (name && !out.name) out.name = name;
    if (email && !out.email) out.email = email;
    if (phone && !out.phone) out.phone = phone;
    if (message && !out.message) out.message = message;
    out.metadata = { ...(out.metadata || {}), ...extra };
  }
  if (out.page_slug || out.form_id) {
    out.metadata = { ...(out.metadata || {}), ...(out.page_slug ? { page_slug: out.page_slug } : {}), ...(out.form_id ? { form_id: out.form_id } : {}) };
  }
  if (!out.form_type) out.form_type = FORM_TYPES.includes(out.page_slug) ? out.page_slug : "general";
  delete out.data;
  delete out.page_slug;
  delete out.form_id;
  return out;
}
