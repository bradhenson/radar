import type {
  AwardRecord, Employee, IsoDate, LeaveRecord, MeetingNote, Task, TeleworkRecord,
  TrainingRequirement, TravelRecord
} from "../models";
import { addDays } from "../../utils/dates";
import { awardDueMap, leaveDayMap, taskDueMap, teleworkDayMap, travelDayMap } from "./calendar";
import { isTripCancelled, isVoucherSettled } from "./travel";
import type { TrainingStatus } from "./training";
import { teleworkStatusLabel } from "./telework";

export interface PlannerSource {
  tasks: Task[];
  leaveRecords: LeaveRecord[];
  travelRecords: TravelRecord[];
  teleworkRecords: TeleworkRecord[];
  awardRecords: AwardRecord[];
  meetingNotes: MeetingNote[];
  trainingStatusList: {
    employee: Pick<Employee, "id" | "displayName">;
    requirement: Pick<TrainingRequirement, "id" | "name">;
    status: TrainingStatus;
  }[];
}

export interface AgendaItem {
  kind: "task" | "leave" | "telework" | "travel" | "awards" | "meetings" | "training";
  id: string;
  title: string;
  employeeId?: string;
  detail: string;
  availability?: string;
}

export interface PlannerDay {
  date: IsoDate;
  items: AgendaItem[];
  due: number;
  /** Unique people with a leave record or trip. Requests still show their actual status. */
  away: number;
}

/** A rolling week. Range records use the calendar's exact inclusion rules.
 * All team commitments stay visible even when the board is filtered. */
export function plannerWeek(source: PlannerSource, start: IsoDate): PlannerDay[] {
  const end = addDays(start, 6);
  const tasks = taskDueMap(source.tasks.filter(t => t.status !== "complete"), start, end);
  const leave = leaveDayMap(source.leaveRecords.filter(l => l.status !== "complete"), start, end);
  const trips = travelDayMap(source.travelRecords, start, end);
  const remote = teleworkDayMap(source.teleworkRecords, start, end);
  const awards = awardDueMap(source.awardRecords, start, end);
  const days = new Map<IsoDate, PlannerDay>();
  for (let i = 0; i < 7; i++) {
    const date = addDays(start, i);
    const items: AgendaItem[] = [];
    const due = tasks.get(date) ?? [];
    const away = new Set<string>();
    for (const t of due) items.push({ kind: "task", id: t.id, title: t.title, detail: "Task due", employeeId: t.employeeId });
    for (const l of leave.get(date) ?? []) {
      away.add(l.employeeId);
      items.push({ kind: "leave", id: l.id, title: "Leave", detail: l.status, employeeId: l.employeeId, availability: "Leave · " + l.status });
    }
    for (const t of trips.get(date) ?? []) {
      away.add(t.employeeId);
      items.push({ kind: "travel", id: t.id, title: t.destination, detail: "Travel", employeeId: t.employeeId, availability: "Travel" });
    }
    for (const r of remote.get(date) ?? []) {
      const detail = teleworkStatusLabel(r.status);
      items.push({ kind: "telework", id: r.id, title: "Telework", detail, employeeId: r.employeeId, availability: "Telework · " + detail });
    }
    for (const a of awards.get(date) ?? []) {
      items.push({ kind: "awards", id: a.id, title: a.title, detail: "Nomination due", employeeId: a.employeeId });
    }
    days.set(date, { date, due: due.length, items, away: away.size });
  }
  for (const m of source.meetingNotes) {
    if (!m.isArchived) days.get(m.meetingDate)?.items.push({ kind: "meetings", id: m.id, title: m.title, detail: "Meeting" });
  }
  for (const r of source.teleworkRecords) {
    if (r.recordType !== "Situational request" && r.expirationDate && !["cancelled", "denied", "expired"].includes(r.status)) {
      days.get(r.expirationDate)?.items.push({ kind: "telework", id: r.id, title: "Telework expires", detail: r.recordType, employeeId: r.employeeId });
    }
  }
  for (const trip of source.travelRecords) {
    if (trip.voucherDueDate && !trip.isArchived && !isTripCancelled(trip) && !isVoucherSettled(trip)) {
      days.get(trip.voucherDueDate)?.items.push({ kind: "travel", id: trip.id, title: trip.destination, detail: "Voucher due", employeeId: trip.employeeId });
    }
  }
  for (const { employee, requirement, status } of source.trainingStatusList) {
    if (status.dueDate && !["not_applicable", "waived", "complete"].includes(status.state)) {
      days.get(status.dueDate)?.items.push({
        kind: "training", id: employee.id + "~" + requirement.id, title: requirement.name,
        detail: "Training due", employeeId: employee.id
      });
    }
  }
  return [...days.values()];
}

/** An overlap is information, never an automatic change to a deadline. */
export function scheduleContext(day: PlannerDay, employeeId?: string): string {
  if (!employeeId) return "";
  const items = day.items.filter(i => i.employeeId === employeeId);
  const notes = new Set<string>();
  for (const i of items) {
    if (i.availability) notes.add(i.availability);
  }
  return [...notes].join(" / ");
}
