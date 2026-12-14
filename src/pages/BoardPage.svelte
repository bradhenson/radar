<script lang="ts">
  // Kanban board (plan sections 12.2 and 13): drag-and-drop with a keyboard
  // alternative, filters, gap-based ordering, and direct Done-to-Archive.
  import { onDestroy, onMount, tick } from "svelte";
  import WorkspaceHeader from "../components/common/WorkspaceHeader.svelte";
  import Icon from "../components/common/Icon.svelte";
  import { app } from "../stores/app.svelte";
  import { ui } from "../stores/ui.svelte";
  import EmptyState from "../components/common/EmptyState.svelte";
  import RichTextView from "../components/common/RichTextView.svelte";
  import WeekPlanner from "../components/board/WeekPlanner.svelte";
  import { router } from "../app/router.svelte";
  import RecurringTasks from "../components/board/RecurringTasks.svelte";
  import Dialog from "../components/common/Dialog.svelte";
  import ConfirmDialog from "../components/common/ConfirmDialog.svelte";
  import type { BulkTaskChange } from "../domain/rules/bulkTasks";
  import { filtersForView, matchingView, savedViewNameError, type BoardViewFilters } from "../domain/rules/savedViews";
  import { isValidIsoDate } from "../utils/dates";
  import { newId } from "../utils/ids";
  import { initials, recordColor } from "../utils/recordAppearance";
  import { recurrenceSummary } from "../domain/rules/recurrence";
  import {
    TASK_PRIORITIES,
    priorityLabel,
    statusLabel,
    type BoardColumnDefinition,
    type SavedBoardView,
    type Task,
    type TaskPriority
  } from "../domain/models";
  import { ANY_PROJECT, matchesBoardSummaryFilter, matchesProjectFilter, NO_PROJECT, type BoardSummaryFilter } from "../domain/rules/boardFilters";
  import { dueState, DUE_STATE_LABELS } from "../domain/rules/dueState";
  import { orderBetween } from "../domain/rules/boardOrder";
  import { staleColumnDays } from "../domain/rules/columnAge";
  import { sortTaskListRows, type SortDirection, type TaskListRow, type TaskListSortKey } from "../domain/rules/taskListSort";
  import { addDays, daysSinceTimestamp, formatDate, formatDateRange } from "../utils/dates";
  import { richTextDocToPlainText } from "../utils/richTextDoc";

  // Keep this working set when a full-page editor temporarily unmounts the board.
  let view = $state(ui.boardView.view);
  let search = $state(ui.boardView.search);
  let filterEmployee = $state(ui.boardView.employee);
  let filterCompetency = $state(ui.boardView.competency);
  let filterProject = $state(ui.boardView.project);
  let filterPriority = $state(ui.boardView.priority);
  let summaryFilter = $state<BoardSummaryFilter>(ui.boardView.summary);
  let compact = $state(ui.boardView.compact);
  let filtersOpen = $state(ui.boardView.filtersOpen);
  let plannerOpen = $state(ui.boardView.plannerOpen);
  let selectedId = $state<string>();
  let planner = $state<WeekPlanner>();
  let plannerToggle = $state<HTMLButtonElement>();
  let dateOpener: HTMLButtonElement | undefined;
  let columnStrip: HTMLDivElement | undefined = $state();
  // Capture position while mounted: bindings may already be cleared when the
  // page's destroy callback runs. Restore again when switching List → Board.
  let horizontalPosition = ui.boardView.scrollLeft;
  const laneOffsets = ui.boardView.laneOffsets;
  $effect(() => {
    const strip = columnStrip;
    if (!strip) return;
    // Wait until the cards are mounted and the lane has a scrollable height.
    const frame = requestAnimationFrame(() => {
      strip.scrollLeft = horizontalPosition;
      for (const lane of strip.querySelectorAll<HTMLElement>("[data-lane]")) {
        lane.scrollTop = laneOffsets.get(lane.dataset.lane!) ?? 0;
      }
    });
    return () => cancelAnimationFrame(frame);
  });
  onDestroy(() => {
    ui.boardView = { view, search, employee: filterEmployee, competency: filterCompetency,
      project: filterProject, priority: filterPriority, summary: summaryFilter,
      sortKey, sortDirection, compact, filtersOpen, plannerOpen, laneOffsets, scrollLeft: horizontalPosition };
  });

  // Reach the exact task from Today even if it is far down a custom lane.
  onMount(() => {
    const id = ui.boardTarget;
    if (!id) return;
    ui.boardTarget = "";
    const frame = requestAnimationFrame(() => {
      const card = Array.from(columnStrip?.querySelectorAll<HTMLElement>("[data-card-id]") ?? [])
        .find(el => el.dataset.cardId === id);
      card?.scrollIntoView({ block: "center", inline: "nearest" });
      card?.querySelector<HTMLButtonElement>(".card-open")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  });

  async function schedule(task: Task, opener: HTMLButtonElement) {
    dateOpener = opener;
    selectedId = task.id;
    plannerOpen = true;
    if (task.startDate && task.startDate > addDays(app.today, 6) && !task.dueDate) {
      ui.plannerStart = task.startDate;
    } else if (task.dueDate && task.dueDate > addDays(app.today, 6)) {
      ui.plannerStart = addDays(task.dueDate, -3);
    } else {
      ui.plannerStart = "";
    }
    ui.plannerDay = "";
    await tick();
    await planner?.focusDays();
  }

  function cancelSchedule() {
    selectedId = undefined;
    if (dateOpener?.isConnected) dateOpener.focus();
    else plannerToggle?.focus();
    dateOpener = undefined;
  }

  function togglePlanner() {
    selectedId = undefined;
    plannerOpen = !plannerOpen;
    if (!plannerOpen) plannerToggle?.focus();
  }

  function dateLabel(task: Task) {
    const date = task.dueDate;
    if (!date) return "Set date";
    if (date === app.today) return "Today";
    if (date === addDays(app.today, 1)) return "Tomorrow";
    const short = formatDateRange(date, undefined, { withYear: date.slice(0, 4) !== app.today.slice(0, 4) });
    return date < app.today ? "Overdue · " + short : short;
  }

  function createInView(defaults: Partial<Task> = {}) {
    const project = app.activeProjects.find(p => p.id === filterProject);
    const employee = app.activeEmployees.find(e => e.id === filterEmployee);
    ui.openNewTask({
      ...(project && { projectId: project.id }),
      ...(employee && { employeeId: employee.id }),
      ...(filterCompetency && { competencyId: filterCompetency }),
      ...(filterPriority && { priority: filterPriority as TaskPriority }),
      ...defaults
    });
  }

  // The Recurring view owns its form; the header's primary button opens it.
  let recurringView: ReturnType<typeof RecurringTasks> | undefined = $state();

  /** "Weekly on Friday" for a card made by a recurring task; empty for ordinary cards. */
  function recurringLabel(task: Task): string {
    if (!task.recurrenceTemplateId) return "";
    const source = app.recurringTasks.find((r) => r.id === task.recurrenceTemplateId);
    return source ? `Recurring: ${recurrenceSummary(source)}` : "Recurring task";
  }

  function openTask(id: string) {
    // A focused/clicked card can scroll into view before a scroll event is
    // delivered. Capture synchronously before the full-page editor opens.
    if (columnStrip) {
      horizontalPosition = columnStrip.scrollLeft;
      for (const lane of columnStrip.querySelectorAll<HTMLElement>("[data-lane]")) {
        laneOffsets.set(lane.dataset.lane!, lane.scrollTop);
      }
    }
    ui.openTaskDetail(id);
  }

  // Keep the shortcuts in place while a filter changes the visible cards.
  let assignees = $derived.by(() => {
    const assigned = new Set(app.tasks.filter(t => !t.isArchived && t.status !== "cancelled").map(t => t.employeeId));
    return app.activeEmployees.filter(e => assigned.has(e.id));
  });
  let employeeSelect = $state<HTMLSelectElement>();
  async function showEmployees() {
    filtersOpen = true;
    await tick();
    employeeSelect?.focus();
  }

  // Dropdown/search filters establish the board's working set. Summary pills
  // then narrow that set without changing their counts underneath the user.
  let baseFilteredTasks = $derived(
    app.tasks.filter((t) => {
      if (t.isArchived) return false;
      if (t.status === "cancelled") return false;
      if (filterEmployee && t.employeeId !== filterEmployee) return false;
      if (filterCompetency && t.competencyId !== filterCompetency) return false;
      if (!matchesProjectFilter(t, filterProject)) return false;
      if (filterPriority && t.priority !== filterPriority) return false;
      if (search) {
        const q = search.toLowerCase();
        const project = app.projects.find(p => p.id === t.projectId);
        const hay = [t.title, richTextDocToPlainText(t.description), ...t.tags, app.employeeName(t.employeeId),
          project?.name, project?.shortName].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
  );

  let visibleTasks = $derived(
    baseFilteredTasks.filter((task) =>
      matchesBoardSummaryFilter(task, summaryFilter, app.today, app.settings.dueSoonDays)
    )
  );

  let columns = $derived(
    app.activeBoardColumns.map((column) => ({
      column,
      tasks: visibleTasks.filter((t) => app.taskBoardColumnId(t) === column.id).sort((a, b) => a.boardOrder - b.boardOrder)
    }))
  );

  // --- list view -------------------------------------------------------------
  // Defaults to the board's own order, so switching views never reshuffles work
  // that was arranged by hand.
  let sortKey = $state<TaskListSortKey>(ui.boardView.sortKey);
  let sortDirection = $state<SortDirection>(ui.boardView.sortDirection);

  const LIST_COLUMNS: { key: TaskListSortKey; label: string; numeric?: boolean }[] = [
    { key: "title", label: "Task" },
    { key: "employee", label: "Assignee" },
    { key: "project", label: "Project" },
    { key: "column", label: "Column" },
    { key: "due", label: "Due" },
    { key: "priority", label: "Priority" },
    { key: "status", label: "Status" }
  ];

  let listRows = $derived.by(() => {
    const columnIndex = new Map(app.activeBoardColumns.map((column, index) => [column.id, index]));
    const rows: TaskListRow[] = visibleTasks.map((task) => {
      const id = app.taskBoardColumnId(task);
      return {
        task,
        employeeName: app.employeeName(task.employeeId),
        projectName: app.projectName(task.projectId),
        columnLabel: app.activeBoardColumns.find((column) => column.id === id)?.label ?? "",
        columnIndex: columnIndex.get(id) ?? columnIndex.size
      };
    });
    return sortTaskListRows(rows, sortKey, sortDirection);
  });

  /** First click sorts ascending; clicking the active column reverses it. */
  function sortBy(key: TaskListSortKey) {
    if (sortKey === key) sortDirection = sortDirection === "asc" ? "desc" : "asc";
    else {
      sortKey = key;
      sortDirection = "asc";
    }
  }

  function ariaSort(key: TaskListSortKey): "ascending" | "descending" | "none" {
    if (sortKey !== key) return "none";
    return sortDirection === "asc" ? "ascending" : "descending";
  }

  /** Moving a task from the list runs the same rules as dropping it on a lane. */
  async function changeColumn(task: Task, columnId: string) {
    if (columnId === app.taskBoardColumnId(task)) return;
    const col = visibleTasks
      .filter((t) => app.taskBoardColumnId(t) === columnId)
      .sort((a, b) => a.boardOrder - b.boardOrder);
    await moveTask(task, columnId, orderBetween(col[col.length - 1]?.boardOrder, undefined));
  }

  let boardStats = $derived({
    total: baseFilteredTasks.length,
    overdue: baseFilteredTasks.filter((task) =>
      matchesBoardSummaryFilter(task, "overdue", app.today, app.settings.dueSoonDays)
    ).length,
    dueSoon: baseFilteredTasks.filter((task) =>
      matchesBoardSummaryFilter(task, "due_soon", app.today, app.settings.dueSoonDays)
    ).length,
    waiting: baseFilteredTasks.filter((task) =>
      matchesBoardSummaryFilter(task, "waiting", app.today, app.settings.dueSoonDays)
    ).length,
    priority: baseFilteredTasks.filter((task) =>
      matchesBoardSummaryFilter(task, "priority", app.today, app.settings.dueSoonDays)
    ).length
  });

  function toggleSummaryFilter(filter: Exclude<BoardSummaryFilter, "">) {
    summaryFilter = summaryFilter === filter ? "" : filter;
  }

  // --- drag and drop --------------------------------------------------------
  let draggingId = $state<string | undefined>(undefined);
  let dropTarget = $state<{ columnId: string; index: number } | undefined>(undefined);
  let draggingColumnId = $state<string | undefined>(undefined);
  let columnDropTarget = $state<{ id: string; position: "before" | "after" } | undefined>(undefined);
  let renamingColumnId = $state<string | undefined>(undefined);
  let columnRenameDraft = $state("");
  let columnRenameInput: HTMLInputElement | undefined = $state();
  let columnRenameSaving = $state(false);

  function onDragStart(e: DragEvent, task: Task) {
    if (draggingColumnId) return;
    draggingId = task.id;
    e.dataTransfer?.setData("text/plain", task.id);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
  }

  function onDragOverColumn(e: DragEvent, columnId: string) {
    if (!draggingId || draggingColumnId) return;
    e.preventDefault();
    const columnEl = e.currentTarget as HTMLElement;
    const cards = Array.from(columnEl.querySelectorAll<HTMLElement>("[data-card-id]")).filter(
      (el) => el.dataset.cardId !== draggingId
    );
    let index = cards.length;
    for (let i = 0; i < cards.length; i++) {
      const rect = cards[i]!.getBoundingClientRect();
      if (e.clientY < rect.top + rect.height / 2) {
        index = i;
        break;
      }
    }
    dropTarget = { columnId, index };
  }

  async function onDrop(e: DragEvent) {
    e.preventDefault();
    if (draggingColumnId) return;
    const id = draggingId;
    const target = dropTarget;
    draggingId = undefined;
    dropTarget = undefined;
    if (!id || !target) return;
    const task = app.tasks.find((t) => t.id === id);
    if (!task) return;
    const col = columns.find((c) => c.column.id === target.columnId);
    if (!col) return;
    const others = col.tasks.filter((t) => t.id !== id);
    const before = others[target.index - 1]?.boardOrder;
    const after = others[target.index]?.boardOrder;
    const order = orderBetween(before, after);
    await moveTask(task, target.columnId, order);
  }

  async function moveTask(task: Task, columnId: string, order: number) {
    await app.moveTaskToBoardColumn(task, columnId, order);
  }

  function onColumnDragStart(e: DragEvent, columnId: string) {
    draggingColumnId = columnId;
    e.dataTransfer?.setData("text/plain", columnId);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
  }

  function onColumnDragOver(e: DragEvent, columnId: string) {
    if (!draggingColumnId || draggingColumnId === columnId) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    columnDropTarget = { id: columnId, position: e.clientX > rect.left + rect.width / 2 ? "after" : "before" };
  }

  async function onColumnDrop(e: DragEvent, columnId: string) {
    if (!draggingColumnId) return;
    e.preventDefault();
    e.stopPropagation();
    const position = columnDropTarget?.id === columnId ? columnDropTarget.position : "before";
    const dragged = draggingColumnId;
    draggingColumnId = undefined;
    columnDropTarget = undefined;
    await app.reorderBoardColumn(dragged, columnId, position);
  }

  function onColumnDragEnd() {
    draggingColumnId = undefined;
    columnDropTarget = undefined;
  }

  function onColumnKeydown(e: KeyboardEvent, column: BoardColumnDefinition) {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      void app.moveBoardColumn(column.id, -1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      void app.moveBoardColumn(column.id, 1);
    } else if (e.key === "F2") {
      e.preventDefault();
      beginColumnRename(column);
    }
  }

  function beginColumnRename(column: BoardColumnDefinition) {
    if (columnRenameSaving) return;
    renamingColumnId = column.id;
    columnRenameDraft = column.label;
    requestAnimationFrame(() => {
      columnRenameInput?.focus();
      columnRenameInput?.select();
    });
  }

  function beginColumnRenameFromDoubleClick(e: MouseEvent, column: BoardColumnDefinition) {
    e.preventDefault();
    e.stopPropagation();
    beginColumnRename(column);
  }

  function cancelColumnRename() {
    if (columnRenameSaving) return;
    renamingColumnId = undefined;
    columnRenameDraft = "";
  }

  async function saveColumnRename(column: BoardColumnDefinition) {
    if (renamingColumnId !== column.id || columnRenameSaving) return;
    const label = columnRenameDraft.trim();
    columnRenameSaving = true;
    try {
      await app.renameBoardColumn(column.id, label);
      renamingColumnId = undefined;
      columnRenameDraft = "";
      if (label !== column.label) app.toast(`Renamed column to "${label}"`, "success");
    } catch (e) {
      app.toast(e instanceof Error ? e.message : String(e), "error");
      requestAnimationFrame(() => columnRenameInput?.focus());
    } finally {
      columnRenameSaving = false;
    }
  }

  function onColumnRenameKeydown(e: KeyboardEvent, column: BoardColumnDefinition) {
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      void saveColumnRename(column);
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelColumnRename();
    }
  }

  function cancelDrag() {
    draggingId = undefined;
    dropTarget = undefined;
    draggingColumnId = undefined;
    columnDropTarget = undefined;
  }

  function clearFilters() {
    search = "";
    filterEmployee = "";
    filterCompetency = "";
    filterProject = "";
    filterPriority = "";
    summaryFilter = "";
    filtersOpen = false;
  }

  function cancelTransientState() {
    if (!draggingId && selectedId) cancelSchedule();
    cancelDrag();
    cancelColumnRename();
  }

  // --- keyboard movement (plan 13.4, 29.4) -----------------------------------
  async function moveByOffset(task: Task, offset: number) {
    const columnIds = app.activeBoardColumns.map((column) => column.id);
    const idx = columnIds.indexOf(app.taskBoardColumnId(task));
    const next = columnIds[idx + offset];
    if (!next) return;
    const col = visibleTasks.filter((t) => app.taskBoardColumnId(t) === next).sort((a, b) => a.boardOrder - b.boardOrder);
    const order = orderBetween(col[col.length - 1]?.boardOrder, undefined);
    await moveTask(task, next, order);
  }

  async function markDone(task: Task) {
    const updated = await app.markTaskDone(task);
    if (updated.employeeId && !updated.performanceInputCreated) {
      ui.performancePromptTask = updated;
    }
  }

  /** Keyboard alternative to drag-reordering inside a column (Alt+↑/↓). */
  async function reorderWithinColumn(task: Task, dir: -1 | 1) {
    const columnId = app.taskBoardColumnId(task);
    const col = visibleTasks
      .filter((t) => app.taskBoardColumnId(t) === columnId)
      .sort((a, b) => a.boardOrder - b.boardOrder);
    const idx = col.findIndex((t) => t.id === task.id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= col.length) return;
    const without = col.filter((t) => t.id !== task.id);
    const before = without[target - 1]?.boardOrder;
    const after = without[target]?.boardOrder;
    await app.moveTaskToBoardColumn(task, columnId, orderBetween(before, after));
  }

  function onCardKeydown(e: KeyboardEvent, task: Task) {
    if (e.key === "Enter") {
      e.preventDefault();
      openTask(task.id);
    } else if (e.key === "[") {
      e.preventDefault();
      void moveByOffset(task, -1);
    } else if (e.key === "]") {
      e.preventDefault();
      void moveByOffset(task, 1);
    } else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && e.altKey) {
      e.preventDefault();
      void reorderWithinColumn(task, e.key === "ArrowUp" ? -1 : 1);
    } else if (e.key.toLowerCase() === "c") {
      e.preventDefault();
      void markDone(task);
    } else if (e.key === "Escape") {
      cancelDrag();
    }
  }

  function checklistProgress(taskId: string): string {
    const items = app.checklistItems.filter((c) => c.taskId === taskId);
    if (items.length === 0) return "";
    return `${items.filter((c) => c.isComplete).length}/${items.length}`;
  }

  const CARD_CHECKLIST_LIMIT = 4;
  const CARD_TAG_LIMIT = 3;

  function cardChecklist(taskId: string) {
    return app.checklistItems.filter((c) => c.taskId === taskId).sort((a, b) => a.order - b.order);
  }

  async function toggleChecklistItem(e: Event, itemId: string) {
    e.stopPropagation();
    const item = app.checklistItems.find((c) => c.id === itemId);
    if (!item) return;
    await app.putRecord("checklistItems", {
      ...item,
      isComplete: !item.isComplete,
      completedAt: !item.isComplete ? new Date().toISOString() : undefined
    });
  }

  let anyFilter = $derived(
    Boolean(search || filterEmployee || filterCompetency || filterProject || filterPriority || summaryFilter)
  );

  let filterCount = $derived([filterEmployee, filterCompetency, filterProject, filterPriority].filter(Boolean).length);
  let boardFilters = $derived<{ value: BoardSummaryFilter; icon: string; label: string; count: number }[]>([
    { value: "", icon: "board", label: "All tasks", count: boardStats.total },
    { value: "due_soon", icon: "clock", label: "Due soon", count: boardStats.dueSoon },
    { value: "overdue", icon: "alert", label: "Overdue", count: boardStats.overdue },
    { value: "waiting", icon: "pause", label: "Waiting", count: boardStats.waiting },
    { value: "priority", icon: "flag", label: "High priority", count: boardStats.priority }
  ]);

  const laneIcons: Record<string, string> = { inbox: "inbox", in_progress: "progress", complete: "done", waiting: "pause" };

  // --- saved views -----------------------------------------------------------
  // A view is a named copy of the filters above. Picking one applies it; the
  // menu shows a view as selected only while the filters still match it.
  let currentFilters = $derived<BoardViewFilters>({
    search,
    employee: filterEmployee,
    competency: filterCompetency,
    project: filterProject,
    priority: filterPriority,
    summary: summaryFilter
  });
  let savedViews = $derived(app.settings.savedBoardViews ?? []);
  let activeView = $derived(matchingView(savedViews, currentFilters));
  let saveViewOpen = $state(false);
  let viewName = $state("");
  let viewError = $state("");
  let pendingViewDelete = $state<SavedBoardView | undefined>(undefined);

  function applyView(id: string) {
    const picked = savedViews.find((v) => v.id === id);
    if (!picked) return;
    const filters = filtersForView(picked, {
      employees: new Set(app.activeEmployees.map((e) => e.id)),
      competencies: new Set(app.competencyList.map((c) => c.id)),
      projects: new Set(app.activeProjects.map((p) => p.id))
    });
    search = filters.search;
    filterEmployee = filters.employee;
    filterCompetency = filters.competency;
    filterProject = filters.project;
    filterPriority = filters.priority;
    summaryFilter = filters.summary;
    filtersOpen = Boolean(filterEmployee || filterProject || filterCompetency || filterPriority);
  }

  function openSaveView() {
    viewName = "";
    viewError = "";
    saveViewOpen = true;
  }

  async function saveView() {
    const error = savedViewNameError(viewName, savedViews, currentFilters);
    if (error) {
      viewError = error;
      return;
    }
    await app.saveBoardViews([...savedViews, { id: newId(), name: viewName.trim(), ...currentFilters }]);
    saveViewOpen = false;
    app.toast(`Saved view "${viewName.trim()}"`, "success");
  }

  async function deleteView(target: SavedBoardView) {
    await app.saveBoardViews(savedViews.filter((v) => v.id !== target.id));
    pendingViewDelete = undefined;
    app.toast(`Deleted view "${target.name}". Your tasks are unchanged.`, "success");
  }

  // --- bulk actions (list view) ---------------------------------------------
  // Selection only ever holds tasks that are on screen: filtering a selected
  // task out of view also drops it from the selection, so a bulk change can
  // never touch a row the user cannot see.
  let selectedIds = $state<string[]>([]);
  let bulkDueDate = $state("");
  let visibleIds = $derived(new Set(visibleTasks.map((t) => t.id)));
  let selection = $derived(selectedIds.filter((id) => visibleIds.has(id)));
  let allSelected = $derived(listRows.length > 0 && selection.length === listRows.length);

  function toggleSelected(id: string) {
    selectedIds = selection.includes(id) ? selection.filter((x) => x !== id) : [...selection, id];
  }

  function toggleSelectAll() {
    selectedIds = allSelected ? [] : listRows.map((row) => row.task.id);
  }

  async function bulk(change: BulkTaskChange) {
    if (selection.length === 0) return;
    await app.bulkUpdateTasks(selection, change);
    // Tasks marked done leave the list; anything else stays selected for a follow-up change.
    if (change.kind === "done") selectedIds = [];
  }

  /** Runs the change picked from a "Move to… / Assign to… / Priority…" menu, then resets the menu. */
  function bulkFromMenu(e: Event, toChange: (value: string) => BulkTaskChange) {
    const menu = e.currentTarget as HTMLSelectElement;
    const value = menu.value;
    menu.value = "";
    if (value) void bulk(toChange(value));
  }
</script>

<svelte:window onkeydown={(e) => e.key === "Escape" && cancelTransientState()} />

<div class="page board-page" class:list-mode={view !== "board"}>
  <WorkspaceHeader title="Tasks" section="Work">
    {#snippet meta()}
      <div class="view-toggle" role="group" aria-label="Task view">
        <button type="button" class:active={view === "board"} aria-pressed={view === "board"} onclick={() => (view = "board")}><Icon name="board" size={16} /> Board</button>
        <button type="button" class:active={view === "list"} aria-pressed={view === "list"} onclick={() => { selectedId = undefined; view = "list"; }}><Icon name="list" size={16} /> List</button>
        <button type="button" class:active={view === "recurring"} aria-pressed={view === "recurring"} onclick={() => { selectedId = undefined; view = "recurring"; }}><Icon name="review" size={16} /> Recurring</button>
      </div>
    {/snippet}
    {#snippet actions()}
      {#if view === "board"}
        <button class="density-toggle" type="button" aria-label={compact ? "✓ Compact cards" : "Compact cards"} aria-pressed={compact} onclick={() => (compact = !compact)} title="Compact cards">
          <Icon name="compact" size={17} /><span>Compact</span>
        </button>
        <button class="toggle-plan" type="button" bind:this={plannerToggle} aria-pressed={plannerOpen} onclick={togglePlanner}>
          <Icon name="planner" size={17} /> Plan week
        </button>
      {/if}
      {#if view === "recurring"}
        <button type="button" class="primary board-new-task" onclick={() => recurringView?.openForm()}><Icon name="plus" size={17} /> New Recurring Task</button>
      {:else}
        <button type="button" class="primary board-new-task" onclick={() => createInView()}><Icon name="plus" size={18} /> New Task</button>
      {/if}
    {/snippet}
  </WorkspaceHeader>

  {#if view === "recurring"}
    <RecurringTasks bind:this={recurringView} />
  {:else}
  <div class="board-toolbar">
    <div class="board-stats" role="group" aria-label="Quick board filters">
      {#each boardFilters as f (f.value)}
        <button type="button" class:active={summaryFilter === f.value} aria-pressed={summaryFilter === f.value}
          data-filter={f.value} onclick={() => f.value ? toggleSummaryFilter(f.value) : (summaryFilter = "")}>
          <Icon name={f.icon} size={16} /> {f.label} <strong>{f.count}</strong>
        </button>
      {/each}
    </div>
    <div class="tools">
      {#if assignees.length}
        <div class="people-filter" role="group" aria-label="Filter by assignee">
          {#each assignees.slice(0, 4) as person (person.id)}
            <button type="button" class="avatar" data-tone={recordColor(person.id)}
              aria-label={"Filter tasks for " + person.displayName} title={person.displayName}
              aria-pressed={filterEmployee === person.id}
              onclick={() => (filterEmployee = filterEmployee === person.id ? "" : person.id)}>
              {initials(person.displayName)}
            </button>
          {/each}
          {#if assignees.length > 4}
            <button type="button" class="avatar" title="All employees" aria-label="Show all employees in filters" onclick={showEmployees}>+{assignees.length - 4}</button>
          {/if}
        </div>
      {/if}
      <div class="search-field">
        <Icon name="search" size={16} />
        <input type="search" placeholder="Search tasks" bind:value={search} aria-label="Search tasks" />
      </div>
      <button class="filter-toggle" type="button" aria-expanded={filtersOpen} onclick={() => (filtersOpen = !filtersOpen)}>
        <Icon name="filter" size={16} /> Filters{filterCount ? " · " + filterCount : ""}
      </button>
    </div>
  </div>
  {#if filtersOpen}
    <div class="filter-fields" role="group" aria-label="Board filters">
      <select bind:this={employeeSelect} bind:value={filterEmployee} aria-label="Filter by employee">
        <option value="">All employees</option>
        {#each app.employees.filter(e => !e.isArchived && (e.activeStatus === "active" || e.id === filterEmployee)) as e (e.id)}<option value={e.id}>{e.displayName}</option>{/each}
      </select>
      <select bind:value={filterCompetency} aria-label="Filter by competency">
        <option value="">All competencies</option>
        {#each app.competencyList as c (c.id)}<option value={c.id}>{c.code}</option>{/each}
      </select>
      <select bind:value={filterProject} aria-label="Filter by project">
        <option value="">All projects</option>
        <option value={ANY_PROJECT}>Any project</option>
        <option value={NO_PROJECT}>No project (competency work)</option>
        {#each app.projects.filter(p => !p.isArchived && (p.status === "active" || p.id === filterProject)) as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
      </select>
      <select bind:value={filterPriority} aria-label="Filter by priority">
        <option value="">All priorities</option>
        {#each TASK_PRIORITIES as p (p.value)}<option value={p.value}>{p.label}</option>{/each}
      </select>
    </div>
  {/if}
  {#if anyFilter || savedViews.length}
    <div class="current-view">
      {#if !filtersOpen}
        {#if filterEmployee}<button type="button" class="applied" onclick={() => (filterEmployee = "")}>{app.employeeName(filterEmployee)} <Icon name="close" size={13} /></button>{/if}
        {#if filterProject}
          <button type="button" class="applied" onclick={() => (filterProject = "")}>
            {filterProject === ANY_PROJECT ? "Any project" : filterProject === NO_PROJECT ? "No project" : app.projects.find(p => p.id === filterProject)?.name ?? "Project"} <Icon name="close" size={13} />
          </button>
        {/if}
        {#if filterCompetency}<button type="button" class="applied" onclick={() => (filterCompetency = "")}>{app.competencyCode(filterCompetency)} <Icon name="close" size={13} /></button>{/if}
        {#if filterPriority}<button type="button" class="applied" onclick={() => (filterPriority = "")}>{priorityLabel(filterPriority as TaskPriority)} <Icon name="close" size={13} /></button>{/if}
      {/if}
      {#if anyFilter}
        <button type="button" class="clear-filters" onclick={clearFilters}>Clear filters</button>
      {/if}
      <div class="saved-views">
        {#if savedViews.length > 0}
          <select
            aria-label="Saved views"
            value={activeView?.id ?? ""}
            onchange={(e) => applyView(e.currentTarget.value)}
          >
            <option value="">{activeView ? "Saved views" : "Saved views…"}</option>
            {#each savedViews as v (v.id)}<option value={v.id}>{v.name}</option>{/each}
          </select>
        {/if}
        {#if activeView}
          <button type="button" class="clear-filters" onclick={() => (pendingViewDelete = activeView)}>Delete view</button>
        {:else if anyFilter}
          <button type="button" class="clear-filters" onclick={openSaveView}>Save view</button>
        {/if}
      </div>
    </div>
  {/if}
  {#if visibleTasks.length === 0 && anyFilter && view === "list"}
    <EmptyState
      message="No tasks match this view."
      hint="Create a task or clear one or more filters."
    />
  {:else if view === "list"}
    {#if listRows.length === 0}
      <EmptyState message="No tasks yet." hint="Use + New Task to add the first one." />
    {:else}
      {#if selection.length > 0}
        <div class="bulk-bar" role="group" aria-label="Bulk actions">
          <strong>{selection.length} selected</strong>
          <select aria-label="Move selected tasks to a column" onchange={(e) => bulkFromMenu(e, (columnId) => ({ kind: "column", columnId }))}>
            <option value="">Move to…</option>
            {#each app.activeBoardColumns as column (column.id)}<option value={column.id}>{column.label}</option>{/each}
          </select>
          <select
            aria-label="Assign selected tasks"
            onchange={(e) => bulkFromMenu(e, (value) => ({ kind: "assign", employeeId: value === "__none" ? undefined : value }))}
          >
            <option value="">Assign to…</option>
            <option value="__none">(nobody)</option>
            {#each app.activeEmployees as e (e.id)}<option value={e.id}>{e.displayName}</option>{/each}
          </select>
          <select
            aria-label="Set priority of selected tasks"
            onchange={(e) => bulkFromMenu(e, (priority) => ({ kind: "priority", priority: priority as TaskPriority }))}
          >
            <option value="">Priority…</option>
            {#each TASK_PRIORITIES as p (p.value)}<option value={p.value}>{p.label}</option>{/each}
          </select>
          <span class="bulk-due">
            <input type="date" bind:value={bulkDueDate} aria-label="Due date for selected tasks" />
            <button type="button" disabled={!isValidIsoDate(bulkDueDate)} onclick={() => void bulk({ kind: "due", dueDate: bulkDueDate })}>Set due date</button>
            <button type="button" onclick={() => void bulk({ kind: "due", dueDate: undefined })}>Clear due date</button>
          </span>
          <button type="button" title="Mark the selected tasks done and move them to Archive" onclick={() => void bulk({ kind: "done" })}>Done</button>
          <span class="spacer"></span>
          <button type="button" class="link small" onclick={() => (selectedIds = [])}>Clear selection</button>
        </div>
      {/if}
      <div class="table-wrap">
      <table class="data task-list">
        <thead>
          <tr>
            <th scope="col" class="select-col">
              <input type="checkbox" aria-label="Select all tasks shown" checked={allSelected} onchange={toggleSelectAll} />
            </th>
            {#each LIST_COLUMNS as column (column.key)}
              <th scope="col" aria-sort={ariaSort(column.key)}>
                <button type="button" class="sort-header" class:sorted={sortKey === column.key} onclick={() => sortBy(column.key)}>
                  {column.label}
                  <span class="sort-arrow" aria-hidden="true">{sortKey === column.key ? (sortDirection === "asc" ? "▲" : "▼") : ""}</span>
                </button>
              </th>
            {/each}
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody>
          {#each listRows as row (row.task.id)}
            {@const task = row.task}
            {@const ds = dueState(task, app.today, app.settings.dueSoonDays)}
            <tr class:row-selected={selection.includes(task.id)}>
              <td class="select-col">
                <input
                  type="checkbox"
                  aria-label={`Select ${task.title}`}
                  checked={selection.includes(task.id)}
                  onchange={() => toggleSelected(task.id)}
                />
              </td>
              <td>
                <button type="button" class="link cell-link" onclick={() => openTask(task.id)}>{task.title}</button>
                {#if checklistProgress(task.id)}
                  <span class="badge checklist-badge">{checklistProgress(task.id)}</span>
                {/if}
              </td>
              <td>
                {#if task.employeeId}
                  <span class="assignee">
                    <span class="avatar" data-tone={recordColor(task.employeeId)} aria-hidden="true">{initials(app.employeeName(task.employeeId))}</span>
                    <span>{row.employeeName}</span>
                  </span>
                {:else}
                  <span class="muted small">Unassigned</span>
                {/if}
              </td>
              <td>{row.projectName || "—"}</td>
              <td>
                <!-- The list's replacement for dragging a card between lanes. -->
                <select
                  class="column-select"
                  aria-label={`Board column for ${task.title}`}
                  value={app.taskBoardColumnId(task)}
                  onchange={(e) => void changeColumn(task, e.currentTarget.value)}
                >
                  {#each app.activeBoardColumns as column (column.id)}
                    <option value={column.id}>{column.label}</option>
                  {/each}
                </select>
              </td>
              <td class="date-cell">
                {#if !task.dueDate}
                  <span class="muted">—</span>
                {:else if ds === "overdue" || ds === "due_today" || ds === "due_soon"}
                  <span class="badge {ds}">{DUE_STATE_LABELS[ds]} {formatDate(task.dueDate)}</span>
                {:else}
                  {formatDate(task.dueDate)}
                {/if}
              </td>
              <td>
                {#if task.priority === "high" || task.priority === "critical"}
                  <span class="badge priority-{task.priority}">{priorityLabel(task.priority)}</span>
                {:else}
                  {priorityLabel(task.priority)}
                {/if}
              </td>
              <td>
                {#if task.status === "waiting"}
                  <span class="badge warning">Waiting {daysSinceTimestamp(task.waitingSince ?? task.updatedAt, app.today)}d</span>
                {:else if task.status === "complete"}
                  <span class="badge success">Complete</span>
                {:else}
                  {statusLabel(task.status)}
                {/if}
              </td>
              <td class="row-action">
                <button type="button" title="Mark done and move to Archive" onclick={() => void markDone(task)}>Done</button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      </div>
    {/if}
  {:else}
    <div class="board-body" class:planning={plannerOpen}>
    {#if !visibleTasks.length && anyFilter}
      <EmptyState message="No tasks match this view." hint="Create a task or clear one or more filters." />
    {:else}
    <div class="columns" aria-label="Task board" bind:this={columnStrip}
      onscroll={(e) => { if (e.currentTarget.isConnected) horizontalPosition = e.currentTarget.scrollLeft; }}>
      {#each columns as col (col.column.id)}
        <section
          class="column bucket-{col.column.id}"
          class:column-drop-before={columnDropTarget?.id === col.column.id && columnDropTarget.position === "before"}
          class:column-drop-after={columnDropTarget?.id === col.column.id && columnDropTarget.position === "after"}
          aria-label={col.column.label}
          ondragover={(e) => onDragOverColumn(e, col.column.id)}
          ondrop={onDrop}
          ondragleave={(e) => {
            if (e.currentTarget === e.target) dropTarget = undefined;
          }}
        >
          <div class="bucket-row">
            <!-- During rename the header intentionally drops its button role and tab stop so the text input is the only interactive element. -->
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <header
              class="bucket-header"
              draggable={renamingColumnId !== col.column.id}
              role={renamingColumnId === col.column.id ? undefined : "button"}
              tabindex={renamingColumnId === col.column.id ? undefined : 0}
              aria-label={renamingColumnId === col.column.id ? undefined : `Drag ${col.column.label} column to reorder. Press F2 to rename.`}
              title={renamingColumnId === col.column.id ? undefined : "Drag to reorder column. Double-click its name or press F2 to rename."}
              ondragstart={(e) => onColumnDragStart(e, col.column.id)}
              ondragover={(e) => onColumnDragOver(e, col.column.id)}
              ondrop={(e) => void onColumnDrop(e, col.column.id)}
              ondragend={onColumnDragEnd}
              onkeydown={(e) => onColumnKeydown(e, col.column)}
            >
              <!-- F2 on the keyboard-accessible header provides the equivalent action. -->
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <div class="bucket-title" ondblclick={(e) => beginColumnRenameFromDoubleClick(e, col.column)}>
                <span class="bucket-color" aria-hidden="true"><Icon name={laneIcons[col.column.id] ?? "board"} size={18} /></span>
                {#if renamingColumnId === col.column.id}
                  <input
                    class="column-name-input"
                    bind:this={columnRenameInput}
                    bind:value={columnRenameDraft}
                    type="text"
                    maxlength="80"
                    aria-label={`Column name for ${col.column.label}`}
                    onkeydown={(e) => onColumnRenameKeydown(e, col.column)}
                    onblur={() => void saveColumnRename(col.column)}
                    onpointerdown={(e) => e.stopPropagation()}
                    ondragstart={(e) => e.preventDefault()}
                    ondblclick={(e) => e.stopPropagation()}
                  />
                {:else}
                  <span class="bucket-label">{col.column.label}</span>
                {/if}
              </div>
              <span class="count">{col.tasks.length}</span>
            </header>
            <button type="button" class="add-card-button" title={"Add task to " + col.column.label}
              aria-label={"Add task to " + col.column.label} onclick={() => createInView({ boardColumnId: col.column.id })}><Icon name="plus" size={19} /></button>
          </div>
          <!-- Edge can deliver a final scroll event after detaching the lane,
               at which point scrollTop reads zero even on a long lane. -->
          <div class="cards" data-lane={col.column.id}
            onscroll={(e) => { if (e.currentTarget.isConnected) laneOffsets.set(col.column.id, e.currentTarget.scrollTop); }}>
            {#if !col.tasks.length}
              <button type="button" class="empty-lane" onclick={() => createInView({ boardColumnId: col.column.id })}>
                <Icon name="plus" size={16} /> Add task
              </button>
            {/if}
            {#each col.tasks as task, i (task.id)}
              {#if dropTarget?.columnId === col.column.id && dropTarget.index === i && draggingId !== task.id}
                <div class="placeholder" aria-hidden="true"></div>
              {/if}
              {@const ds = dueState(task, app.today, app.settings.dueSoonDays)}
              {@const statusDiverges = col.column.mapsToStatus && col.column.mapsToStatus !== task.status}
              {@const columnDays = col.column.mapsToStatus === "complete" ? undefined : staleColumnDays(task, app.today, app.settings.taskStaleDays)}
              {@const items = cardChecklist(task.id)}
              {@const progress = items.filter(c => c.isComplete).length}
              {@const project = app.projects.find(p => p.id === task.projectId && !p.isArchived)}
              <article
                class="task-card"
                class:compact
                class:scheduling={selectedId === task.id}
                class:dragging={draggingId === task.id}
                data-card-id={task.id}
                draggable="true"
                ondragstart={(e) => onDragStart(e, task)}
                ondragend={cancelDrag}
              >
                {#if task.projectId || task.priority === "high" || task.priority === "critical"}
                  <div class="attributes">
                    {#if task.projectId}
                      <button class="project-link" data-tone={recordColor(task.projectId)} type="button" disabled={!project}
                        title={project?.name} onclick={() => router.go("projects", task.projectId)}>
                        <Icon name="projects" size={14} /><span>{app.projectName(task.projectId)}</span>
                      </button>
                    {/if}
                    {#if task.priority === "high" || task.priority === "critical"}
                      <span class="priority" class:critical={task.priority === "critical"}><Icon name="flag" size={13} />{priorityLabel(task.priority)}</span>
                    {/if}
                  </div>
                {/if}
                <!-- A dedicated button carries card navigation and keyboard
                     movement. The checklist and action buttons remain real,
                     separate controls rather than nested inside role=button. -->
                <button
                  type="button"
                  class="card-open"
                    title="Enter opens · [ ] move between columns · Alt+↑/↓ reorder · C marks done and archives"
                  onclick={() => openTask(task.id)}
                  onkeydown={(e) => onCardKeydown(e, task)}
                >
                  <span class="card-title">{task.title}</span>
                  {#if task.tags.length}
                    <span class="card-tags">
                      {#each task.tags.slice(0, CARD_TAG_LIMIT) as tag (tag)}<span class="card-tag">{tag}</span>{/each}
                      {#if task.tags.length > CARD_TAG_LIMIT}<span class="card-tag more" title={task.tags.slice(CARD_TAG_LIMIT).join(", ")}>+{task.tags.length - CARD_TAG_LIMIT}</span>{/if}
                    </span>
                  {/if}
                  {#if !compact && task.showOnCard === "description" && task.description}
                    <div class="card-preview"><RichTextView value={task.description} compact /></div>
                  {/if}
                  {#if task.status === "waiting" || task.status === "complete" || statusDiverges || columnDays !== undefined}
                    <span class="card-meta">
                      {#if task.status === "waiting"}
                        <span class="badge warning" title="Waiting">
                          Waiting {daysSinceTimestamp(task.waitingSince ?? task.updatedAt, app.today)}d
                        </span>
                      {/if}
                      {#if task.status === "complete"}
                        <span class="badge success">Complete{task.completedDate ? ` ${formatDate(task.completedDate)}` : ""}</span>
                      {/if}
                      {#if columnDays !== undefined}
                        <span class="badge column-age" title={`In ${col.column.label} for ${columnDays} days`}>In column {columnDays}d</span>
                      {/if}
                      {#if statusDiverges && task.status !== "waiting" && task.status !== "complete"}
                        <span class="badge" title="Task status differs from what this column implies">{statusLabel(task.status)}</span>
                      {/if}
                    </span>
                  {/if}
                </button>
                {#if !compact && task.showOnCard === "checklist"}
                  {#if items.length}
                    <ul class="card-checklist">
                      {#each items.slice(0, CARD_CHECKLIST_LIMIT) as item (item.id)}
                        <li>
                          <label class="card-check">
                            <input
                              type="checkbox"
                              checked={item.isComplete}
                              aria-label={`Toggle "${item.title}"`}
                              onchange={(e) => void toggleChecklistItem(e, item.id)}
                            />
                            <span class:done={item.isComplete}>{item.title}</span>
                          </label>
                        </li>
                      {/each}
                    </ul>
                    {#if items.length > CARD_CHECKLIST_LIMIT}
                      <div class="card-checklist-more">+{items.length - CARD_CHECKLIST_LIMIT} more</div>
                    {/if}
                  {/if}
                {/if}
                {#if items.length}
                  <div class="check-progress">
                    <progress value={progress} max={items.length} aria-label="Checklist progress"></progress>
                    <span>{progress}/{items.length}</span>
                  </div>
                {/if}
                {#if task.status !== "complete" || task.employeeId || task.recurrenceTemplateId}
                  <div class="card-footer">
                    {#if task.status !== "complete"}
                      <button type="button" class="set-date {ds}"
                        aria-label={"Schedule " + task.title + (task.dueDate ? ", " + DUE_STATE_LABELS[ds] + " " + formatDate(task.dueDate) : "")}
                        title={task.dueDate ? "Change due date · " + formatDate(task.dueDate) : "Set due date"}
                        onclick={e => void schedule(task, e.currentTarget)}>
                        <Icon name={ds === "due_soon" ? "clock" : ds === "overdue" ? "alert" : "calendar"} size={14} /> {dateLabel(task)}
                      </button>
                    {/if}
                    {#if task.recurrenceTemplateId}
                      <span class="recurring-mark" title={recurringLabel(task)}>
                        <Icon name="review" size={14} />
                        <span class="sr-only">{recurringLabel(task)}</span>
                      </span>
                    {/if}
                    {#if task.employeeId}
                      <button type="button" class="assignee" title={"Open " + app.employeeName(task.employeeId)}
                        onclick={() => router.go("employees", task.employeeId)}>
                        <span class="avatar" data-tone={recordColor(task.employeeId)} aria-hidden="true">{initials(app.employeeName(task.employeeId))}</span>
                        <span>{app.employeeName(task.employeeId)}</span>
                      </button>
                    {/if}
                  </div>
                {/if}
                <button class="done-action" type="button" title="Mark done and move to Archive"
                  aria-label="Mark task done and move to Archive" onclick={() => void markDone(task)}>
                  <Icon name="check" size={13} />
                </button>
              </article>
            {/each}
            {#if dropTarget?.columnId === col.column.id && dropTarget.index >= col.tasks.filter((t) => t.id !== draggingId).length}
              <div class="placeholder" aria-hidden="true"></div>
            {/if}
          </div>
        </section>
      {/each}
    </div>
    {/if}
    {#if plannerOpen}
      <WeekPlanner bind:this={planner} {draggingId} {selectedId} oncancel={cancelSchedule} onclose={togglePlanner}
        ondropcard={cancelDrag} oncreate={dueDate => createInView({ dueDate })} />
    {/if}
    </div>
  {/if}
  {/if}
</div>

{#if saveViewOpen}
  <Dialog title="Save View" onclose={() => (saveViewOpen = false)}>
    <form
      onsubmit={(e) => {
        e.preventDefault();
        void saveView();
      }}
    >
      <p class="small muted">Saves the search and filters as they are now, so you can come back to them from the Saved views menu.</p>
      <label for="view-name">Name <span class="req">*</span></label>
      <input id="view-name" type="text" bind:value={viewName} maxlength="60" style="width:100%" />
      {#if viewError}<div class="field-error" role="alert">{viewError}</div>{/if}
      <div class="view-dialog-actions">
        <button type="button" onclick={() => (saveViewOpen = false)}>Cancel</button>
        <button type="submit" class="primary">Save view</button>
      </div>
    </form>
  </Dialog>
{/if}

{#if pendingViewDelete}
  <ConfirmDialog
    title="Delete saved view"
    message={`Delete the saved view "${pendingViewDelete.name}"? Only the saved filters are removed; no tasks change.`}
    confirmLabel="Delete view"
    danger
    onconfirm={() => void deleteView(pendingViewDelete!)}
    oncancel={() => (pendingViewDelete = undefined)}
  />
{/if}

<style>
  .saved-views {
    display: flex;
    align-items: center;
    gap: .4rem;
    margin-left: auto;
  }
  .view-dialog-actions {
    display: flex;
    justify-content: flex-end;
    gap: .5rem;
    margin-top: 1rem;
  }
  .bulk-bar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: .5rem;
    margin-bottom: .6rem;
    padding: .55rem .8rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
    background: var(--accent-soft);
  }
  .bulk-bar .spacer {
    flex: 1;
  }
  .bulk-due {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: .35rem;
  }
  .task-list .select-col {
    width: 2.2rem;
    text-align: center;
  }
  .task-list tr.row-selected td {
    background: color-mix(in srgb, var(--accent-soft) 55%, transparent);
  }
  /* The board fills the space under the top bar exactly: header and toolbar
     take their natural height and the column row absorbs the rest, so columns
     always end at the window edge and cards scroll inside their lane. This
     replaces viewport math (100vh minus estimated chrome) that overestimated
     the fit and left the page ~2rem taller than the window, so the app always
     showed a scrollbar with nothing meaningful to scroll to. The height must
     be definite (not min-height) for the columns' max-height to resolve. */
  .board-page {
    max-width: none;
    padding: 1.35rem 1.6rem .6rem;
    display: flex;
    flex-direction: column;
    height: calc(100vh - var(--topbar-h));
  }
  .board-page :global(.workspace-header) { margin-bottom: .8rem; }
  .board-page :global(.workspace-heading) { column-gap: 1rem; }
  .density-toggle, .toggle-plan, .board-new-task, .filter-toggle, .applied {
    display: inline-flex; align-items: center; justify-content: center; gap: .45rem; white-space: nowrap;
    font-size: .84rem; min-height: 2.25rem;
  }
  .density-toggle { color: var(--text-muted); background: transparent; border-color: transparent; box-shadow: none; }
  .density-toggle:hover { background: var(--surface-2); }
  .density-toggle[aria-pressed="true"], .toggle-plan[aria-pressed="true"], .filter-toggle[aria-expanded="true"], .applied {
    background: var(--accent-soft); color: var(--accent); border-color: color-mix(in srgb, var(--accent) 38%, transparent);
  }
  /* The board pins itself to the window so lanes scroll internally. The list is
     an ordinary document that grows with its rows, so it takes normal page flow
     and lets the window scroll instead. */
  .board-page.list-mode {
    height: auto;
    display: block;
  }

  .board-new-task {
    white-space: nowrap;
  }
  /* Sortable headers: the whole heading is the control, so the hit target
     matches what the column header looks like. */
  .sort-header {
    display: inline-flex;
    align-items: center;
    gap: .3rem;
    min-height: 0;
    margin: -.2rem -.35rem;
    padding: .2rem .35rem;
    border: 0;
    border-radius: .3rem;
    background: transparent;
    box-shadow: none;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
  }
  .sort-header:hover { background: var(--surface); color: var(--text); }
  .sort-header.sorted { color: var(--text); }
  .sort-arrow { font-size: .6rem; }
  .task-list td { vertical-align: middle; }
  .column-select {
    min-height: 1.9rem;
    padding: .1rem 1.4rem .1rem .4rem;
    font-size: .82rem;
  }
  .task-list .row-action { text-align: right; white-space: nowrap; }
  .task-list .row-action button {
    min-height: 1.8rem;
    padding: .1rem .55rem;
    font-size: .78rem;
  }
  .board-toolbar, .board-stats, .tools, .current-view, .search-field {
    display: flex; align-items: center; flex-wrap: wrap; gap: .5rem;
  }
  .board-toolbar { justify-content: space-between; margin-bottom: 1rem; flex-shrink: 0; }
  .board-stats { gap: .25rem; }
  .board-stats button {
    display: inline-flex; align-items: center; gap: .4rem; padding: .3rem .6rem;
    background: transparent; color: var(--text-muted); border: 1px solid transparent;
    box-shadow: none; font-size: .82rem; white-space: nowrap; border-radius: 2rem;
  }
  .board-stats button:hover { background: var(--surface-2); color: var(--text); }
  .board-stats button.active { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
  .board-stats strong { font-size: .74rem; font-weight: 650; border-radius: 1rem; padding: .04rem .4rem; background: var(--surface-2); }
  .board-stats .active strong { background: var(--accent-soft); }
  .board-stats [data-filter="priority"] :global(svg), .board-stats [data-filter="overdue"] :global(svg) { color: var(--danger); }
  .board-stats [data-filter="due_soon"] :global(svg) { color: var(--warning); }
  .tools { flex-wrap: nowrap; }
  .people-filter { display: flex; padding-right: .65rem; }
  .people-filter .avatar {
    --face: var(--ink, var(--text-muted));
    position: relative; min-height: 0; padding: 0; box-shadow: none;
    width: 2.15rem; height: 2.15rem; margin-left: -.37rem;
    border: 2px solid var(--bg); font-size: .7rem;
  }
  .people-filter .avatar:hover, .people-filter .avatar:focus-visible,
  .people-filter .avatar[aria-pressed="true"] { z-index: 1; border-color: var(--face); }
  .people-filter .avatar[aria-pressed="true"] { text-decoration: underline; text-underline-offset: .15rem; }
  @media (max-width: 1260px) { .people-filter { display: none; } }
  .search-field { flex-wrap: nowrap; gap: 0; position: relative; color: var(--text-muted); min-width: 0; }
  .search-field :global(svg) { position: absolute; left: .7rem; pointer-events: none; }
  .search-field input { padding-left: 2rem; width: 12rem; min-width: 0; font-size: .82rem; }
  .filter-toggle { min-height: 2.1rem; padding-inline: .7rem; }
  .filter-fields { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .6rem; margin-bottom: 1rem; }
  .current-view { margin-bottom: 1rem; }
  .clear-filters, .applied { min-height: 1.9rem; font-size: .8rem; padding: .2rem .55rem; }
  .applied { white-space: normal; overflow-wrap: anywhere; }
  .current-view select { min-height: 1.9rem; max-width: min(14rem, 40vw); font-size: .8rem; padding-block: .2rem; }
  .board-body { flex: 1; min-height: 17rem; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); container-type: inline-size; }
  .board-body.planning { grid-template-columns: minmax(0, 1fr) clamp(18rem, 22vw, 22rem); gap: 1rem; }
  .columns {
    display: flex; gap: .65rem; overflow-x: auto; padding: 0 0 .4rem;
  }
  .column {
    --lane: var(--bucket-color, var(--text-muted));
    min-width: 14rem; flex: 1 0 0; max-width: 26rem;
    display: flex; flex-direction: column;
  }
  /* Fit the four default lanes on smaller laptops. Custom lanes can still scroll. */
  @container (min-width: 49rem) and (max-width: 58rem) {
    .columns { gap: .5rem; }
    .column { min-width: 11.75rem; }
    .column .task-card { padding-inline: .7rem; }
    .column .attributes { flex-wrap: wrap; }
    .column .bucket-row { padding-inline: .5rem; gap: .2rem; }
    .column .bucket-header, .column .bucket-title { gap: .32rem; font-size: .88rem; }
  }
  @container (min-width: 62rem) and (max-width: 92rem) {
    .planning .columns { gap: .6rem; }
    .planning .column { min-width: 12rem; }
    .planning .task-card { padding-inline: .65rem; }
    .planning .card-footer { flex-wrap: nowrap; }
    .planning .set-date { flex: none; }
    .planning button.assignee span:last-child { position: absolute; clip-path: inset(50%); width: 1px; }
  }
  @container (min-width: 62rem) and (max-width: 71rem) {
    .planning .column { min-width: 10.25rem; }
    .planning .bucket-row { padding-inline: .4rem; gap: .12rem; }
    .planning .bucket-header, .planning .bucket-title { gap: .32rem; font-size: .83rem; }
    .planning .cards { padding-inline: .1rem; }
    .planning .task-card { padding-inline: .58rem; }
    .planning .card-title { font-size: .9rem; }
    .planning .attributes, .planning .card-footer { flex-wrap: wrap; }
  }
  .column.column-drop-before {
    box-shadow: -4px 0 0 var(--accent), var(--shadow);
  }
  .column.column-drop-after {
    box-shadow: 4px 0 0 var(--accent), var(--shadow);
  }
  .bucket-row {
    display: flex; align-items: center; gap: .4rem; padding: .5rem .55rem .5rem .8rem;
    background: color-mix(in srgb, var(--lane) 11%, transparent);
    border-radius: 12px; margin: 0 .22rem .6rem;
  }
  .bucket-header {
    display: flex; align-items: center; gap: .65rem; min-width: 0; flex: 1;
    cursor: grab; user-select: none; padding: .2rem 0;
  }
  .bucket-header:active {
    cursor: grabbing;
  }
  .bucket-title {
    display: flex;
    align-items: center;
    min-width: 0;
    gap: .5rem;
    font-weight: 700;
    font-size: .94rem;
    color: var(--text);
  }
  .bucket-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .column-name-input {
    width: 100%;
    min-width: 0;
    min-height: 1.7rem;
    margin: -.18rem 0;
    padding: .12rem .35rem;
    border-color: var(--accent);
    border-radius: .35rem;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-weight: 700;
    line-height: 1.2;
    cursor: text;
  }
  .bucket-color { display: inline-flex; color: var(--lane); }
  .column .count {
    background: color-mix(in srgb, var(--lane) 16%, transparent); color: var(--text);
    padding: .05rem .42rem; border-radius: 1rem; font-weight: 650; font-size: .75rem;
  }
  .bucket-inbox { --bucket-color: light-dark(#306ace, #8cbaff); }
  .bucket-in_progress { --bucket-color: var(--violet); }
  .bucket-waiting { --bucket-color: light-dark(#ac6003, #ffc569); }
  .bucket-complete { --bucket-color: var(--success); }
  .add-card-button, .empty-lane {
    display: inline-flex; align-items: center; justify-content: center; gap: .3rem;
    padding: 0; min-height: 1.75rem; width: 1.75rem; color: var(--text-muted);
    border: 0; box-shadow: none; background: transparent;
  }
  .add-card-button:hover, .empty-lane:hover { background: var(--surface); color: var(--accent); }
  .empty-lane { width: 100%; min-height: 2.65rem; border: 1px dashed var(--border-strong); font-size: .82rem; }
  .add-card-button { color: var(--lane); }
  .cards { padding: .12rem .22rem .5rem; overflow-y: auto; flex: 1; }
  .task-card {
    background: var(--surface); border: 1px solid var(--border);
    border-radius: 14px; box-shadow: 0 2px 4px #102e4010, 0 1px 1px #102e4008;
    padding: .95rem 1rem .85rem; margin-bottom: .7rem;
    cursor: grab; position: relative;
    transition: border-color .15s ease, box-shadow .15s ease, background .15s ease;
  }
  .task-card.scheduling, .task-card:hover,
  .task-card:focus-within {
    background: color-mix(in srgb, var(--surface) 88%, var(--accent-soft));
    border-color: color-mix(in srgb, var(--accent) 50%, var(--border));
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--accent) 34%, transparent),
      0 4px 12px rgba(16, 24, 40, .13);
    transform: none;
    z-index: 2;
  }
  .task-card.dragging { opacity: .4; }
  .card-open {
    display: block;
    width: 100%;
    min-height: 0;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    color: inherit;
    cursor: pointer;
    text-align: left;
    font: inherit;
  }
  .card-open:focus {
    outline: 2px solid var(--accent);
    outline-offset: 3px;
  }
  .card-title {
    display: block; font-size: .97rem; font-weight: 620; line-height: 1.38; letter-spacing: -.008em;
    margin-bottom: .55rem; padding-right: 1.4rem; overflow-wrap: anywhere;
  }
  .attributes + .card-open .card-title { padding-right: 0; }
  .attributes, .project-link, .priority, .set-date, .check-progress { display: flex; align-items: center; }
  .attributes { gap: .5rem; margin: 0 1.5rem .55rem 0; }
  .project-link, .set-date, button.assignee, .done-action {
    padding: 0; min-height: 0; border: 0; box-shadow: none; background: none; font-size: .76rem;
  }
  .project-link, .priority { font-weight: 600; font-size: .73rem; gap: .25rem; }
  .project-link {
    min-width: 0; background: color-mix(in srgb, var(--ink) 12%, transparent); color: var(--ink);
    padding: .12rem .45rem; border-radius: .4rem;
  }
  .project-link span { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
  .project-link :global(svg) { flex: none; }
  .project-link:hover, button.assignee:hover, .set-date:hover { text-decoration: underline; }
  .priority { color: var(--danger); }
  .priority.critical { background: var(--overdue-bg); color: var(--overdue-fg); padding: .06rem .35rem; border-radius: .35rem; }
  .card-tags { display: flex; flex-wrap: wrap; gap: .25rem; margin-bottom: .5rem; }
  .card-tag {
    padding: .05rem .38rem; border-radius: 5px; background: var(--surface-2);
    color: var(--text-muted); font-size: .73rem; max-width: 9rem;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .card-tag.more { background: transparent; border: 1px dashed var(--border-strong); }
  :global(:root[data-density="compact"]) .task-card, .task-card.compact {
    padding: .52rem .65rem .42rem; margin-bottom: .4rem;
  }
  .compact .card-title { font-size: .85rem; margin-bottom: .25rem; }
  .compact .attributes { margin-bottom: .25rem; }
  .compact .card-footer { padding-top: 0; margin-top: 0; border: 0; }
  .card-preview {
    margin: 0 0 .5rem;
    color: var(--text-muted);
    font-size: .8rem;
    line-height: 1.4;
    display: -webkit-box;
    line-clamp: 3;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  .card-checklist {
    list-style: none;
    margin: 0 0 .5rem;
    padding: 0;
  }
  .card-check {
    display: flex;
    align-items: baseline;
    gap: .4rem;
    margin: 0 0 .18rem;
    font-weight: 400;
    font-size: .8rem;
    line-height: 1.35;
    cursor: pointer;
  }
  .card-check input { cursor: pointer; flex: 0 0 auto; transform: translateY(1px); }
  .card-check span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .card-check .done { text-decoration: line-through; color: var(--text-muted); }
  .card-checklist-more {
    color: var(--text-muted);
    font-size: .74rem;
    margin: 0 0 .5rem 1.5rem;
  }
  .card-meta {
    display: flex;
    flex-wrap: wrap;
    gap: .25rem;
    margin-bottom: .55rem;
  }
  .checklist-badge::before {
    content: "☑ ";
  }
  .recurring-mark {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: .25rem;
    color: var(--text-muted);
    font-size: .72rem;
    font-weight: 600;
  }
  .check-progress { gap: .6rem; font-size: .73rem; color: var(--text-muted); margin: .3rem 0 .55rem; }
  .check-progress progress { height: 5px; border: 0; min-width: 0; flex: 1; border-radius: 5px; overflow: hidden; appearance: none; }
  .check-progress progress::-webkit-progress-bar { background: var(--surface-2); }
  .check-progress progress::-webkit-progress-value { background: var(--accent); border-radius: 5px; }
  .card-footer {
    display: flex; align-items: center; flex-wrap: wrap; gap: .35rem;
    margin-top: .3rem; padding-top: .25rem;
  }
  .set-date { gap: .32rem; color: var(--text-muted); min-height: 1.42rem; font-weight: 550; }
  .set-date.due_today, .set-date.overdue { padding: .16rem .45rem; border-radius: 7px; }
  .set-date.due_today { color: var(--duesoon-fg); background: var(--duesoon-bg); }
  .set-date.due_soon { color: var(--warning); }
  .set-date.overdue { color: var(--overdue-fg); background: var(--overdue-bg); }
  button.assignee { margin-left: auto; }
  .assignee {
    display: inline-flex;
    align-items: center;
    gap: .35rem;
    min-width: 0;
    color: var(--text-muted);
    font-size: .78rem;
    font-weight: 600;
  }
  .assignee span:last-child {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .avatar {
    display: inline-grid;
    place-items: center;
    width: 1.65rem;
    height: 1.65rem;
    border-radius: 999px;
    --face: var(--ink, var(--accent));
    background: color-mix(in srgb, var(--face) 20%, light-dark(#fff, #132432));
    color: color-mix(in srgb, var(--face) 76%, var(--text));
    font-size: .63rem;
    font-weight: 800;
    flex: 0 0 auto;
  }
  .done-action {
    display: grid; place-items: center; position: absolute; top: .85rem; right: .78rem;
    width: 1.1rem; height: 1.1rem; color: transparent; border: 1.5px solid var(--border-strong); border-radius: 100%;
  }
  .done-action::after { content: ""; position: absolute; inset: -.3rem; }
  .task-card:hover .done-action, .task-card:focus-within .done-action { color: var(--text-muted); }
  .task-card .done-action:hover, .task-card .done-action:focus-visible {
    color: var(--success-fg); border-color: var(--success); background: var(--success-bg);
  }
  .compact .done-action, :global(:root[data-density="compact"]) .done-action { top: .55rem; right: .55rem; }
  .placeholder {
    height: 3rem;
    border: 2px dashed color-mix(in srgb, var(--accent) 70%, var(--border));
    border-radius: var(--radius);
    margin-bottom: .55rem;
    background: var(--accent-soft);
  }
  @media (max-width: 1410px) {
    .board-stats { gap: .05rem; }
    .board-stats button { padding-inline: .45rem; }
    .search-field input { width: 10rem; }
  }
  @media (max-width: 1330px) {
    .board-stats button { gap: .28rem; padding-inline: .32rem; }
    .search-field input { width: 9rem; }
  }
  @media (max-width: 1200px) {
    .density-toggle span { display: none; }
    .board-page { padding-inline: 1rem; }
    .filter-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (min-width: 761px) and (max-height: 850px) {
    .board-page, :global(:root[data-density="compact"]) .board-page { padding-block: .75rem .2rem; }
    .board-page :global(.workspace-header), .board-toolbar { margin-bottom: .6rem; }
    .board-page :global(h1) { font-size: 1.65rem; }
    .bucket-row { padding-block: .28rem; margin-bottom: .4rem; }
    .task-card:not(.compact) { padding-block: .75rem .6rem; margin-bottom: .5rem; }
  }
  @media (max-width: 1080px) {
    .board-stats button { padding-inline: .23rem; }
    .search-field input { width: 8rem; }
  }
  @media (max-width: 940px) {
    .board-page :global(.workspace-header) { display: flex; flex-wrap: wrap; justify-content: space-between; }
    .board-body.planning { grid-template-columns: minmax(0, 1fr) 16.5rem; gap: .6rem; }
  }
  @media (max-width: 760px) {
    .board-page { padding: .95rem .75rem; height: auto; }
    .board-page :global(.workspace-heading) { gap: .45rem; }
    .board-page :global(.view-toggle button) { padding-inline: .38rem; }
    .board-stats { flex-wrap: nowrap; max-width: 100%; overflow-x: auto; }
    .board-stats button { font-size: .76rem; }
    .board-body, .board-body.planning { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto; }
    .board-body :global(.planner) { grid-row: 1; max-height: 25rem; }
    .column { flex: 0 0 min(81vw, 18rem); max-height: max(18rem, calc(100vh - 19.5rem)); }
    .tools, .search-field, .search-field input { flex: 1; }
  }
</style>
