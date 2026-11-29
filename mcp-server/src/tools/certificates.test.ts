import { describe, it, expect, vi } from "vitest";
import { LmsSession } from "../session.js";
import {
  certificateStatus,
  registerCertificateTools,
  describeEligibility,
  originForHost,
  verifyUrlFor,
} from "./certificates.js";

/**
 * Unit tests for the pure helpers behind the certificate tools. The Supabase
 * calls themselves are covered by RLS and the `issue_certificate_if_eligible`
 * function; what is worth pinning here is the shaping the widgets depend on.
 */

const NOW = new Date("2026-07-29T12:00:00.000Z");

describe("certificateStatus", () => {
  it("is valid when there is no expiry and no revocation", () => {
    expect(certificateStatus({ revoked_at: null, expires_at: null }, NOW)).toBe("valid");
  });

  it("is valid when the expiry is still in the future", () => {
    expect(
      certificateStatus({ revoked_at: null, expires_at: "2027-01-01T00:00:00Z" }, NOW)
    ).toBe("valid");
  });

  it("is expired once a non-null expiry has passed", () => {
    expect(
      certificateStatus({ revoked_at: null, expires_at: "2026-02-02T09:00:00Z" }, NOW)
    ).toBe("expired");
  });

  it("revoked wins over expired", () => {
    expect(
      certificateStatus(
        { revoked_at: "2026-03-01T00:00:00Z", expires_at: "2026-02-02T00:00:00Z" },
        NOW
      )
    ).toBe("revoked");
  });
});

describe("originForHost", () => {
  it("uses https for real domains", () => {
    expect(originForHost("code-academy.lmsplatform.com")).toBe(
      "https://code-academy.lmsplatform.com"
    );
  });

  it("uses http for the lvh.me / localhost dev hosts, port included", () => {
    expect(originForHost("default.lvh.me:3000")).toBe("http://default.lvh.me:3000");
    expect(originForHost("localhost:3000")).toBe("http://localhost:3000");
  });
});

describe("verifyUrlFor", () => {
  it("builds the public verify path", () => {
    expect(verifyUrlFor("https://school.example.com", "ABC123")).toBe(
      "https://school.example.com/verify/ABC123"
    );
  });

  it("returns null when the origin or the code is unknown", () => {
    expect(verifyUrlFor(null, "ABC123")).toBeNull();
    expect(verifyUrlFor("https://school.example.com", null)).toBeNull();
  });
});

describe("describeEligibility", () => {
  it("reports an already-issued certificate with its id", () => {
    const out = describeEligibility({
      success: false,
      reason: "Certificate already issued",
      certificateId: "cert-1",
    });
    expect(out).toContain("already issued");
    expect(out).toContain("cert-1");
  });

  it("names the missing criteria when the student falls short", () => {
    const out = describeEligibility({
      success: false,
      reason: "Not eligible for certificate",
      completion: {
        eligible: false,
        completedLessons: 14,
        totalLessons: 22,
        submittedExams: 2,
        totalExams: 3,
        averageExamScore: 64,
        criteria: { minLessonCompletionPct: 100, minExamPassScore: 70 },
      },
    });
    expect(out).toContain("lessons 14/22");
    expect(out).toContain("needs 100%");
    expect(out).toContain("exams 2/3");
    expect(out).toContain("avg score 64");
  });

  it("passes the no-template refusal through verbatim — it is the fixable one", () => {
    // `calculate_course_completion` collapses a missing template into a plain
    // not-eligible with this reason and no completion figures at all.
    const out = describeEligibility({
      eligible: false,
      reason: "No active certificate template for this course",
    });
    expect(out).toBe("No active certificate template for this course.");
  });

  it("says eligible when the RPC reports success", () => {
    expect(
      describeEligibility({ success: true, eligible: true, completion: { eligible: true } })
    ).toContain("Eligible");
  });

  it("degrades gracefully on a null result", () => {
    expect(describeEligibility(null)).toContain("could not be determined");
  });
});


describe("certificate administrative response", () => {
  type Result = { isError?: boolean; content?: { text?: string }[] };
  type Handler = (input: { certificate_id: string; reason: string }, ctx: unknown) => Promise<Result>;
  let handler: Handler;
  registerCertificateTools({
    tool: (def: { name: string }, cb: Handler) => {
      if (def.name === "lms_revoke_certificate") handler = cb;
    },
  } as never);

  const certId = "11111111-1111-4111-8111-111111111111";
  const tenantId = "22222222-2222-4222-8222-222222222222";
  const input = { certificate_id: certId, reason: "Test audit reason" };
  function fixture(isAdmin: boolean, applied: boolean) {
    const row = { certificate_id: certId, course_id: null, tenant_id: tenantId, user_id: null, revoked_at: null };
    const read = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn(async () => ({ data: row, error: null })) };
    read.select.mockReturnValue(read);
    read.eq.mockReturnValue(read);
    const write = {
      update: vi.fn(), eq: vi.fn(), is: vi.fn(), select: vi.fn(),
      maybeSingle: vi.fn(async () => ({ data: applied ? { certificate_id: certId, revoked_at: "2026-11-29T12:00:00Z" } : null, error: null })),
    };
    write.update.mockReturnValue(write);
    write.eq.mockReturnValue(write);
    write.is.mockReturnValue(write);
    write.select.mockReturnValue(write);
    const from = vi.fn().mockReturnValueOnce(read).mockReturnValueOnce(write);
    const spy = vi.spyOn(LmsSession, "fromContext").mockReturnValue({
      isAdmin: () => isAdmin, getClient: () => ({ from }),
      getTenantId: () => tenantId, getUserId: () => "33333333-3333-4333-8333-333333333333",
    } as unknown as LmsSession);
    return { from, write, spy };
  }

  it("requires an administrator before accessing records", async () => {
    const f = fixture(false, false);
    try {
      expect((await handler(input, {})).isError).toBe(true);
      expect(f.from).not.toHaveBeenCalled();
    } finally { f.spy.mockRestore(); }
  });

  it("does not report a successful update when no record was changed", async () => {
    const f = fixture(true, false);
    try {
      expect((await handler(input, {})).isError).toBe(true);
      expect(f.write.is).toHaveBeenCalledWith("revoked_at", null);
    } finally { f.spy.mockRestore(); }
  });

  it("confirms a recorded update for the administrator", async () => {
    const f = fixture(true, true);
    try {
      expect((await handler(input, {})).isError).not.toBe(true);
      expect(f.write.eq).toHaveBeenCalledWith("tenant_id", tenantId);
      expect(f.write.select).toHaveBeenCalledWith("certificate_id, revoked_at");
    } finally { f.spy.mockRestore(); }
  });
});
