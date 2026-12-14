// Cross-page UI state for full-page editors and global dialogs opened from
// anywhere in the application.

import type { PerformanceInput, Task } from "../domain/models";
import type { BoardSummaryFilter } from "../domain/rules/boardFilters";
import type { SortDirection, TaskListSortKey } from "../domain/rules/taskListSort";
import { router } from "../app/router.svelte";

class UiState {
  // Session-only presentation state. Returning from a full-page task editor
  // restores the working view without adding preferences to operator backups.
  boardView = {
    view: "board" as "board" | "list" | "recurring",
    search: "", employee: "", competency: "", project: "", priority: "",
    summary: "" as BoardSummaryFilter,
    sortKey: "column" as TaskListSortKey,
    sortDirection: "asc" as SortDirection,
    compact: false,
    scrollLeft: 0,
    laneOffsets: new Map<string, number>(),
    filtersOpen: false,
    plannerOpen: false
  };
  plannerStart = $state("");
  plannerDay = $state<string | null>("");
  projectView = { portfolio: true, search: "", showClosed: false, expandedId: undefined as string | undefined };
  todayView: {
    severity: "" | "critical" | "high" | "medium" | "low" | "info";
    reason: "" | "overdue" | "due_today" | "due_soon" | "waiting_too_long" | "training";
    agenda: boolean;
  } = { severity: "", reason: "", agenda: false };
  boardTarget = "";

  /** Enter a specific working set from a project, person or attention item. */
  showOnBoard(target: { employee?: string; project?: string; taskId?: string }): void {
    this.boardView = {
      ...this.boardView, view: "board", employee: target.employee ?? "", project: target.project ?? "",
      search: "", competency: "", priority: "", summary: "", scrollLeft: 0, laneOffsets: new Map(), filtersOpen: false
    };
    this.boardTarget = target.taskId ?? "";
    router.go("board");
  }
  /** Session-only: the report and options last shown on the Reports page. */
  reportView = {
    kind: "availability" as "availability" | "telework" | "training" | "workload" | "writeup",
    weeks: 4,
    employeeId: "",
    cycleId: ""
  };
  /** One-shot request from another page to open a specific report. */
  reportRequest: { kind: "writeup"; employeeId: string; cycleId: string } | undefined = undefined;
  newTaskOpen = $state(false);
  newTaskDefaults = $state<Partial<Task>>({});
  /** Title-first quick capture dialog (global). */
  quickAddOpen = $state(false);
  /** Low-friction capture dialog available from any page. */
  quickNoteOpen = $state(false);
  /** Global search palette (Ctrl+K). */
  searchOpen = $state(false);
  /** Task id currently open in the full-page editor. */
  detailTaskId = $state<string | undefined>(undefined);
  /** Completed task for the "create performance input?" prompt. */
  performancePromptTask = $state<Task | undefined>(undefined);
  /** Prefill for the full-page performance input form; undefined = closed. */
  performanceFormPrefill = $state<Partial<PerformanceInput> | undefined>(undefined);
  /** Existing performance input open in the full-page editor; undefined = closed. */
  performanceFormInput = $state<PerformanceInput | undefined>(undefined);
  /**
   * Task id for the "archive this task?" prompt shown after a performance
   * input is saved for a completed task. An id (not a Task snapshot) so the
   * prompt always acts on the current record.
   */
  archivePromptTaskId = $state<string | undefined>(undefined);

  closePerformanceForm(): void {
    this.performanceFormPrefill = undefined;
    this.performanceFormInput = undefined;
  }

  openNewTask(defaults: Partial<Task> = {}): void {
    this.newTaskDefaults = defaults;
    this.newTaskOpen = true;
  }

  closeNewTask(): void {
    this.newTaskDefaults = {};
    this.newTaskOpen = false;
  }

  openTaskDetail(id: string): void {
    this.detailTaskId = id;
  }
}

export const ui = new UiState();
