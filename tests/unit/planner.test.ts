import { describe, expect, it } from "vitest";
import { plannerWeek, scheduleContext, type PlannerSource } from "../../src/domain/rules/planner";
import type { LeaveRecord, Task, TravelRecord } from "../../src/domain/models";

const start = "2026-12-29";
const stamp = { createdAt: start + "T12:00:00Z", updatedAt: start + "T12:00:00Z" };
const task: Task = {
  ...stamp, id: "task", title: "Review", status: "open", priority: "normal", boardOrder: 1,
  dueDate: start, tags: [], isArchived: false, performanceInputCreated: false
};
const leave: LeaveRecord = {
  ...stamp, id: "leave", employeeId: "e1", status: "requested", startDate: "2026-12-22", endDate: "2026-12-30"
};
const trip: TravelRecord = {
  ...stamp, id: "trip", employeeId: "e1", startDate: start, endDate: start, destination: "Test site",
  iptConcurrence: "pending", dtsAuthorizationStatus: "created", voucherDueDate: "2027-01-04"
};

function week(source: Partial<PlannerSource>) {
  return plannerWeek({
    tasks: [], leaveRecords: [], travelRecords: [], teleworkRecords: [], awardRecords: [],
    meetingNotes: [], trainingStatusList: [], ...source
  }, start);
}

describe("week planner", () => {
  it("uses exactly seven local dates and the calendar priority order, regardless of lane name", () => {
    const days = week({ tasks: [
      { ...task, boardColumnId: "complete" }, { ...task, id: "critical", priority: "critical" },
      { ...task, id: "closed", status: "complete" }, { ...task, id: "cancelled", status: "cancelled" },
      { ...task, id: "archived", isArchived: true }, { ...task, id: "none", dueDate: undefined },
      { ...task, id: "end", dueDate: "2027-01-04" }, { ...task, id: "later", dueDate: "2027-01-05" }
    ] });
    expect(days).toHaveLength(7);
    expect(days[0]?.date).toBe(start);
    expect(days[6]?.date).toBe("2027-01-04");
    expect(days[0]?.due).toBe(2);
    expect(days.flatMap(d => d.items.map(i => i.id))).toEqual(["critical", "task", "end"]);
  });

  it("counts a person once across overlapping trips and leave, and keeps pending status visible", () => {
    const days = week({
      leaveRecords: [leave, { ...leave, id: "l2" }, { ...leave, id: "l3", employeeId: "e2", status: "cancelled" }],
      travelRecords: [trip, { ...trip, id: "t2", employeeId: "e2", tripStatus: "cancelled" }]
    });
    expect(days.map(d => d.away)).toEqual([1, 1, 0, 0, 0, 0, 0]);
    expect(scheduleContext(days[0]!, "e1")).toBe("Leave · requested / Travel");
    expect(scheduleContext(days[0]!, "e2")).toBe("");
    expect(scheduleContext(days[0]!)).toBe("");
    expect(days[6]?.items.map(i => i.detail)).toEqual(["Voucher due"]);
    expect(scheduleContext(days[6]!, "e1")).toBe("");
  });

  it("keeps remote work separate from absence and suppresses cancelled or settled events", () => {
    const remote = { ...stamp, id: "r1", recordType: "Situational request", employeeId: "e1",
      effectiveDate: start, expirationDate: "2026-12-31", status: "pending" as const };
    const days = week({
      teleworkRecords: [remote, { ...remote, id: "r2", status: "denied" },
        { ...remote, id: "r3", recordType: "Agreement", status: "active" }],
      travelRecords: [{ ...trip, voucherStatus: "submitted" }, { ...trip, id: "t2", isArchived: true }]
    });
    expect(days[1]?.away).toBe(0);
    expect(scheduleContext(days[2]!, "e1")).toBe("Telework · Pending");
    expect(days[2]?.items.map(i => i.id)).toEqual(["r1", "r3"]);
    expect(days[6]?.items).toEqual([]);
  });

  it("includes linked training, meetings and nominations without truncating a busy day", () => {
    const row = { employee: { id: "e", displayName: "Example" }, requirement: { id: "r", name: "Workshop" },
      status: { state: "due_soon" as const, dueDate: start, needsAction: true } };
    const meeting = { ...stamp, id: "m", title: "Review", meetingDate: start, meetingType: "Staff",
      attendeeEmployeeIds: [], isArchived: false };
    const award = { ...stamp, id: "a", employeeId: "e", title: "Nomination", status: "Draft",
      nominationDueDate: start, relatedPerformanceInputIds: [] };
    const days = week({
      meetingNotes: [meeting, { ...meeting, id: "old", isArchived: true }],
      awardRecords: [award, { ...award, id: "sent", status: "Submitted" }],
      trainingStatusList: [row, { ...row, status: { ...row.status, state: "waived" } },
        ...Array.from({ length: 25 }, (_, i) => ({ ...row, employee: { ...row.employee, id: "e" + i } }))]
    });
    expect(days[0]?.items).toHaveLength(28);
    expect(days[0]?.items.slice(0, 3).map(i => i.id)).toEqual(["a", "m", "e~r"]);
  });
});
