// Writes the UI still shapes the Base44 way, translated to the real columns.
import { describe, it, expect } from "vitest";
import {
  inboundEmailWrite, companyWrite, automationRuleWrite, dropFields, formSubmissionWrite,
} from "@/entities/normalizers";

describe("inboundEmailWrite", () => {
  it("maps a hand-added email onto real columns and marks it manual", () => {
    const out = inboundEmailWrite(
      { from_email: "a@x.com", body: "hi", received_date: "2026-12-16T10:00:00Z", processed: false, processing_status: "pending" },
      "create"
    );
    expect(out).toMatchObject({ body_text: "hi", received_at: "2026-12-16T10:00:00Z", ingest_channel: "manual", processing_status: "pending" });
    for (const k of ["body", "received_date", "processed"]) expect(out).not.toHaveProperty(k);
  });

  it("uses only statuses the CHECK allows", () => {
    expect(inboundEmailWrite({ processing_status: "completed" }).processing_status).toBe("processed");
    expect(inboundEmailWrite({ processing_status: "processing" }).processing_status).toBe("pending");
    expect(inboundEmailWrite({ processing_status: "failed" }).processing_status).toBe("failed");
  });

  it("links the created record and keeps failure text only for failures", () => {
    const ok = inboundEmailWrite({ processed: true, processing_status: "completed", created_job_id: "j1", processing_notes: "Created job" });
    expect(ok).toMatchObject({ resulting_entity_type: "job", resulting_entity_id: "j1", processing_status: "processed" });
    expect(ok.processed_at).toBeTruthy();
    expect(ok).not.toHaveProperty("processing_notes");
    expect(ok).not.toHaveProperty("error_message");

    const bad = inboundEmailWrite({ processing_status: "failed", processing_notes: "boom" });
    expect(bad.error_message).toBe("boom");
    expect(inboundEmailWrite({ created_candidate_id: "c1" })).toMatchObject({ resulting_entity_type: "candidate", resulting_entity_id: "c1" });
  });

  it("drops fields with no column and does not tag updates as manual", () => {
    const out = inboundEmailWrite({ response_sent: true, match_score: 80 }, "update");
    expect(out).toEqual({});
  });
});

describe("other write translators", () => {
  it("keeps a company's type in raw_data instead of failing the insert", () => {
    expect(companyWrite({ name: "Acme", type: "client" })).toEqual({ name: "Acme", raw_data: { type: "client" } });
    expect(companyWrite({ name: "Acme", type: "" })).toEqual({ name: "Acme" });
  });

  it("maps automation run counters to run_count / last_run_at", () => {
    expect(automationRuleWrite({ trigger_count: 3, last_triggered: "t" })).toEqual({ run_count: 3, last_run_at: "t" });
  });

  it("drops analytics fields that have no column", () => {
    expect(dropFields(["usage_count", "last_used"])({ title: "x", usage_count: 2, last_used: "t" })).toEqual({ title: "x" });
  });

  it("turns the Contact form payload into a valid form_submissions row", () => {
    const out = formSubmissionWrite({
      page_slug: "contact", form_id: "contact_main",
      data: { name: "Ann", email: "ann@x.com", company: "Acme", message: "Hello" },
    });
    expect(out).toMatchObject({
      form_type: "contact", name: "Ann", email: "ann@x.com", message: "Hello",
      metadata: { company: "Acme", page_slug: "contact", form_id: "contact_main" },
    });
    for (const k of ["data", "page_slug", "form_id"]) expect(out).not.toHaveProperty(k);
    expect(formSubmissionWrite({ page_slug: "pricing", data: {} }).form_type).toBe("general");
  });
});
