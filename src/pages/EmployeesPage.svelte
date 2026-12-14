<script lang="ts">
  // Employee directory (plan 12.3).
  import { app } from "../stores/app.svelte";
  import { ui } from "../stores/ui.svelte";
  import { router } from "../app/router.svelte";
  import { initials, recordColor } from "../utils/recordAppearance";
  import EmployeeForm from "../components/forms/EmployeeForm.svelte";
  import Dialog from "../components/common/Dialog.svelte";
  import EmptyState from "../components/common/EmptyState.svelte";
  import Icon from "../components/common/Icon.svelte";
  import WorkspaceHeader from "../components/common/WorkspaceHeader.svelte";
  import { compareDates, daysBetween, formatDate, formatDateRange } from "../utils/dates";
  import { toCsv } from "../utils/csv";
  import { downloadText, backupFilename } from "../utils/download";
  import type { Employee } from "../domain/models";
  import { activeProfileFields, activeProfileSections, formattedProfileValue } from "../domain/employeeProfile";
  import { travelPhase } from "../domain/rules/travel";
  import { isTeleworkingOn } from "../domain/rules/telework";

  const NO_COMPETENCY_FILTER = "__none";
  const STALE_INPUT_DAYS = 30;

  type SortKey = "name" | "competency" | "training";
  type SummaryFilter = "" | "overdue" | "training" | "stale_input" | "on_leave" | "on_travel";

  let search = $state("");
  let filterCompetency = $state("");
  let showInactive = $state(false);
  let formOpen = $state(false);
  let editing = $state<Employee | undefined>(undefined);
  let sortKey = $state<SortKey>("name");
  let sortAsc = $state(true);
  let summaryFilter = $state<SummaryFilter>("");

  let rows = $derived(
    app.employees
      .filter((e) => {
        if (!showInactive && (e.activeStatus !== "active" || e.isArchived)) return false;
        if (filterCompetency === NO_COMPETENCY_FILTER && e.competencyId) return false;
        if (filterCompetency && filterCompetency !== NO_COMPETENCY_FILTER && e.competencyId !== filterCompetency) return false;
        if (search) {
          const needle = search.toLowerCase();
          const profileMatch = activeProfileFields(app.settings).some((field) =>
            formattedProfileValue(e, field).toLowerCase().includes(needle)
          );
          if (!e.displayName.toLowerCase().includes(needle) && !profileMatch) return false;
        }
        return true;
      })
      .map((e) => {
        const open = app.tasks.filter(
          (t) => t.employeeId === e.id && !t.isArchived && t.status !== "complete" && t.status !== "cancelled"
        );
        const overdue = open.filter((t) => t.dueDate && compareDates(t.dueDate, app.today) < 0);
        const trainingDue = app.employeeTrainingRecords.filter((r) => {
          if (r.employeeId !== e.id || r.status === "not_applicable" || r.status === "waived") return false;
          const d = r.status === "complete" ? r.expirationDate : r.dueDate;
          return Boolean(d && compareDates(d, app.today) <= 0);
        });
        const inputs = app.performanceInputs.filter((p) => p.employeeId === e.id && !p.isArchived);
        const lastInput = inputs.map((p) => p.inputDate).sort().at(-1);
        // Prefer leave happening now; otherwise select the nearest future
        // absence. Array insertion order is not a scheduling rule.
        const upcomingLeave = app.leaveRecords
          .filter((l) => l.employeeId === e.id && !["cancelled", "complete"].includes(l.status) && compareDates(l.endDate, app.today) >= 0)
          .sort((a, b) => {
            const aNow = compareDates(a.startDate, app.today) <= 0;
            const bNow = compareDates(b.startDate, app.today) <= 0;
            if (aNow !== bNow) return aNow ? -1 : 1;
            return compareDates(a.startDate, b.startDate) || compareDates(a.endDate, b.endDate);
          })[0];
        const onLeaveNow = Boolean(upcomingLeave && compareDates(upcomingLeave.startDate, app.today) <= 0);
        const upcomingTravel = app.travelRecords
          .filter((t) => {
            if (t.employeeId !== e.id || t.isArchived) return false;
            const phase = travelPhase(t, app.today);
            return phase === "on_travel" || phase === "upcoming";
          })
          .sort((a, b) => {
            const aNow = travelPhase(a, app.today) === "on_travel";
            const bNow = travelPhase(b, app.today) === "on_travel";
            if (aNow !== bNow) return aNow ? -1 : 1;
            return compareDates(a.startDate, b.startDate) || compareDates(a.endDate, b.endDate);
          })[0];
        const onTravelNow = Boolean(upcomingTravel && travelPhase(upcomingTravel, app.today) === "on_travel");
        const teleworkToday = app.teleworkRecords.some((t) => t.employeeId === e.id && isTeleworkingOn(t, app.today));
        const staleInput = !lastInput || daysBetween(lastInput, app.today) > STALE_INPUT_DAYS;
        return {
          e,
          openCount: open.length,
          overdueCount: overdue.length,
          trainingDueCount: trainingDue.length,
          lastInput,
          upcomingLeave,
          onLeaveNow,
          upcomingTravel,
          onTravelNow,
          teleworkToday,
          staleInput
        };
      })
  );

  let stats = $derived({
    overdue: rows.reduce((n, r) => n + r.overdueCount, 0),
    trainingDue: rows.reduce((n, r) => n + r.trainingDueCount, 0),
    staleInput: rows.filter((r) => r.staleInput).length,
    onLeave: rows.filter((r) => r.onLeaveNow).length,
    onTravel: rows.filter((r) => r.onTravelNow).length
  });

  let visibleRows = $derived(
    rows.filter((r) => {
      switch (summaryFilter) {
        case "overdue":
          return r.overdueCount > 0;
        case "training":
          return r.trainingDueCount > 0;
        case "stale_input":
          return r.staleInput;
        case "on_leave":
          return r.onLeaveNow;
        case "on_travel":
          return r.onTravelNow;
        default:
          return true;
      }
    })
  );

  let sorted = $derived.by(() => {
    const dir = sortAsc ? 1 : -1;
    const cmp = (a: (typeof rows)[number], b: (typeof rows)[number]): number => {
      switch (sortKey) {
        case "competency":
          return app.competencyCode(a.e.competencyId).localeCompare(app.competencyCode(b.e.competencyId));
        case "training":
          return a.trainingDueCount - b.trainingDueCount;
        default:
          return a.e.displayName.localeCompare(b.e.displayName);
      }
    };
    return [...visibleRows].sort((a, b) => cmp(a, b) * dir || a.e.displayName.localeCompare(b.e.displayName));
  });

  function toggleSummaryFilter(filter: Exclude<SummaryFilter, "">) {
    summaryFilter = summaryFilter === filter ? "" : filter;
  }

  function setSort(key: SortKey) {
    if (sortKey === key) {
      sortAsc = !sortAsc;
    } else {
      sortKey = key;
      // Numeric columns start with the biggest problems on top.
      sortAsc = key === "name" || key === "competency";
    }
  }

  function ariaSort(key: SortKey): "ascending" | "descending" | undefined {
    return sortKey === key ? (sortAsc ? "ascending" : "descending") : undefined;
  }

  // CSV export with explicit column selection. The default is a minimal
  // operational dataset; profile fields must be opted into per export and
  // are never remembered.
  type ExportRow = (typeof rows)[number];
  interface ExportColumn {
    id: string;
    header: string;
    value: (r: ExportRow) => string | number | undefined;
  }
  interface ExportGroup {
    id: string;
    label: string;
    defaultOn: boolean;
    columns: ExportColumn[];
  }

  let exportGroups = $derived.by<ExportGroup[]>(() => {
    const groups: ExportGroup[] = [{
      id: "operational",
      label: "Operational",
      defaultOn: true,
      columns: [
        { id: "name", header: "Employee", value: (r) => r.e.displayName },
        { id: "competency", header: "Competency", value: (r) => app.competencyCode(r.e.competencyId) },
        { id: "status", header: "Active status", value: (r) => r.e.activeStatus },
        { id: "open", header: "Open tasks", value: (r) => r.openCount },
        { id: "overdue", header: "Overdue tasks", value: (r) => r.overdueCount },
        { id: "training", header: "Training due", value: (r) => r.trainingDueCount },
        { id: "lastInput", header: "Last performance input", value: (r) => r.lastInput },
        { id: "lastCheckIn", header: "Last check-in", value: (r) => r.e.lastCheckInDate }
      ]
    }];
    const fields = activeProfileFields(app.settings);
    for (const section of activeProfileSections(app.settings)) {
      const sectionFields = fields.filter((field) => field.sectionId === section.id);
      if (sectionFields.length) groups.push({
        id: `profile-${section.id}`,
        label: section.label,
        defaultOn: false,
        columns: sectionFields.map((field) => ({ id: `profile-${field.id}`, header: field.label, value: (row) => formattedProfileValue(row.e, field) }))
      });
    }
    return groups;
  });

  let exportOpen = $state(false);
  let exportSelected = $state<Record<string, boolean>>({});

  function openExportDialog() {
    const selection: Record<string, boolean> = {};
    for (const group of exportGroups) {
      for (const col of group.columns) selection[col.id] = group.defaultOn;
    }
    exportSelected = selection;
    exportOpen = true;
  }

  function setGroup(group: ExportGroup, on: boolean) {
    for (const col of group.columns) exportSelected[col.id] = on;
  }

  function groupState(group: ExportGroup): "all" | "some" | "none" {
    const on = group.columns.filter((c) => exportSelected[c.id]).length;
    return on === group.columns.length ? "all" : on === 0 ? "none" : "some";
  }

  let selectedColumns = $derived(exportGroups.flatMap((g) => g.columns).filter((c) => exportSelected[c.id]));
  let profileSelected = $derived(
    exportGroups.filter((g) => g.id.startsWith("profile-")).some((g) => g.columns.some((c) => exportSelected[c.id]))
  );

  async function exportCsv() {
    if (selectedColumns.length === 0) return;
    const csv = toCsv(
      selectedColumns.map((c) => c.header),
      sorted.map((r) => selectedColumns.map((c) => c.value(r)))
    );
    try {
      if (await downloadText(backupFilename("RADAR_Employees", "csv"), csv, "text/csv")) exportOpen = false;
    } catch {
      app.toast("Employee export failed", "error");
    }
  }
</script>

{#snippet sortHeader(key: SortKey, label: string)}
  <button type="button" class="th-sort" onclick={() => setSort(key)}>
    {label}<span class="sort-arrow" aria-hidden="true">{sortKey === key ? (sortAsc ? "▲" : "▼") : ""}</span>
  </button>
{/snippet}

{#snippet textOrDash(value: string | undefined)}
  {#if value}{value}{:else}<span class="muted">—</span>{/if}
{/snippet}

<div class="page">
  <WorkspaceHeader title="Employees" section="People">
    {#snippet filters()}
      <div class="filter-pills" aria-label="Quick employee filters">
        <button type="button" class:alert={stats.overdue > 0} class:active={summaryFilter === "overdue"} aria-pressed={summaryFilter === "overdue"} onclick={() => toggleSummaryFilter("overdue")}><strong>{stats.overdue}</strong> overdue tasks</button>
        <button type="button" class:warn={stats.trainingDue > 0} class:active={summaryFilter === "training"} aria-pressed={summaryFilter === "training"} onclick={() => toggleSummaryFilter("training")}><strong>{stats.trainingDue}</strong> training due</button>
        <button type="button" class:warn={stats.staleInput > 0} class:active={summaryFilter === "stale_input"} aria-pressed={summaryFilter === "stale_input"} onclick={() => toggleSummaryFilter("stale_input")}><strong>{stats.staleInput}</strong> no input {STALE_INPUT_DAYS}+ days</button>
        <button type="button" class:active={summaryFilter === "on_leave"} aria-pressed={summaryFilter === "on_leave"} onclick={() => toggleSummaryFilter("on_leave")}><strong>{stats.onLeave}</strong> on leave now</button>
        <button type="button" class:active={summaryFilter === "on_travel"} aria-pressed={summaryFilter === "on_travel"} onclick={() => toggleSummaryFilter("on_travel")}><strong>{stats.onTravel}</strong> on travel now</button>
      </div>
    {/snippet}
    {#snippet actions()}
      <button
        type="button"
        class="primary"
        onclick={() => {
          editing = undefined;
          formOpen = true;
        }}>+ Add Employee</button
      >
    {/snippet}
  </WorkspaceHeader>

  <div class="toolbar record-toolbar">
    <input type="search" placeholder="Search employees…" bind:value={search} aria-label="Search employees" />
    <select bind:value={filterCompetency} aria-label="Filter by competency">
      <option value="">All competencies</option>
      <option value={NO_COMPETENCY_FILTER}>No competency</option>
      {#each app.competencyList as c (c.id)}<option value={c.id}>{c.code}</option>{/each}
    </select>
    <label class="inline-toggle">
      <input type="checkbox" bind:checked={showInactive} /> Show inactive
    </label>
    <span class="spacer"></span>
    <button type="button" onclick={openExportDialog}>Export CSV…</button>
    <span class="result-count">{sorted.length} shown</span>
  </div>

  {#if sorted.length === 0}
    <EmptyState
      message={summaryFilter ? "No employees match this quick filter." : "No employees match."}
      hint={summaryFilter ? "Select the active summary card again to clear it." : "Add an employee, or load sample data from Settings."}
    />
  {:else}
    <!-- Wide table scrolls inside this container; the Name column and the
         header row stay pinned so rows remain identifiable. -->
    <div class="table-scroll">
    <table class="data employee-table">
      <thead>
        <tr>
          <th aria-sort={ariaSort("name")}>{@render sortHeader("name", "Name")}</th>
          <th aria-sort={ariaSort("competency")}>{@render sortHeader("competency", "Competency")}</th>
          <th>IPT</th>
          <th>Tasks</th>
          <th aria-sort={ariaSort("training")}>{@render sortHeader("training", "Training")}</th>
          <th>Leave</th>
          <th>Travel</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {#each sorted as r (r.e.id)}
          <!-- Row click is a mouse convenience; the name link is the keyboard path. -->
          <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions -->
          <tr onclick={() => router.go("employees", r.e.id)}>
            <td>
              <button
                type="button"
                class="link cell-link"
                onclick={(ev) => {
                  ev.stopPropagation();
                  router.go("employees", r.e.id);
                }}>
                <span aria-hidden="true" class="initials" data-tone={recordColor(r.e.id)}>{initials(r.e.displayName)}</span>
                {r.e.displayName}
              </button>
              {#if r.onLeaveNow || r.onTravelNow || r.teleworkToday}
                <span class="where-today">
                  {#if r.onLeaveNow}<span class="where-chip" title="On leave today"><Icon name="leave" size={12} /> Leave</span>{/if}
                  {#if r.onTravelNow}<span class="where-chip" title="On travel today"><Icon name="travel" size={12} /> Travel</span>{/if}
                  {#if r.teleworkToday && !r.onLeaveNow && !r.onTravelNow}<span class="where-chip" title="Teleworking today"><Icon name="telework" size={12} /> Telework</span>{/if}
                </span>
              {/if}
            </td>
            <td>{@render textOrDash(app.competencyCode(r.e.competencyId))}</td>
            <td>{@render textOrDash(r.e.team)}</td>
            <td>
              <button type="button" class="link employee-board" aria-label={"Open board for " + r.e.displayName + ", " + r.openCount + " open tasks"}
                title="View tasks on board" onclick={(ev) => { ev.stopPropagation(); ui.showOnBoard({ employee: r.e.id }); }}>
                <Icon name="board" size={15} /> {r.openCount} open
              </button>
            </td>
            <td>
              {#if r.trainingDueCount}
                <span class="badge warning">{r.trainingDueCount} due</span>
              {:else}
                <!-- Current is the normal state: plain text, so "due" badges stand out. -->
                <span class="muted">Current</span>
              {/if}
            </td>
            <td>
              {#if r.upcomingLeave}
                {#if r.onLeaveNow}
                  <span class="badge warning">On leave</span>
                  <span class="small muted">until {formatDate(r.upcomingLeave.endDate)}</span>
                {:else}
                  {formatDateRange(r.upcomingLeave.startDate, r.upcomingLeave.endDate)}
                {/if}
              {:else}
                <span class="muted">—</span>
              {/if}
            </td>
            <td>
              {#if r.upcomingTravel}
                {#if r.onTravelNow}
                  <span class="badge warning">On travel</span>
                  <span class="small muted">until {formatDate(r.upcomingTravel.endDate)}</span>
                {:else}
                  {formatDateRange(r.upcomingTravel.startDate, r.upcomingTravel.endDate)}
                {/if}
              {:else}
                <span class="muted">—</span>
              {/if}
            </td>
            <td>
              <button
                type="button"
                class="icon-btn"
                aria-label="Edit employee"
                title="Edit"
                onclick={(ev) => {
                  ev.stopPropagation();
                  editing = r.e;
                  formOpen = true;
                }}><Icon name="edit" size={16} /></button
              >
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
    </div>
  {/if}
</div>

{#if formOpen}
  <EmployeeForm employee={editing} onclose={() => (formOpen = false)} />
{/if}

{#if exportOpen}
  <Dialog title="Export employees (CSV)" onclose={() => (exportOpen = false)}>
    <p class="small muted" style="margin-top:0">
      Choose which columns to include. The export covers the {sorted.length} employee(s) currently shown.
      Profile fields are off by default and must be selected for each export.
    </p>
    {#each exportGroups as group (group.id)}
      <fieldset class="export-group">
        <legend>
          <label class="group-toggle">
            <input
              type="checkbox"
              checked={groupState(group) === "all"}
              indeterminate={groupState(group) === "some"}
              onchange={(e) => setGroup(group, (e.currentTarget as HTMLInputElement).checked)}
            />
            {group.label}
          </label>
        </legend>
        <div class="export-columns">
          {#each group.columns as col (col.id)}
            <label class="col-toggle">
              <input type="checkbox" bind:checked={exportSelected[col.id]} />
              {col.header}
            </label>
          {/each}
        </div>
      </fieldset>
    {/each}
    {#if profileSelected}
      <p class="field-error" role="alert">
        This export may include personal information (PII). Only export it when required, store the
        file in an approved location, and delete it when no longer needed.
      </p>
    {/if}
    <div class="dialog-actions">
      <button type="button" onclick={() => (exportOpen = false)}>Cancel</button>
      <button type="button" class="primary" onclick={exportCsv} disabled={selectedColumns.length === 0}>
        Export {selectedColumns.length} column{selectedColumns.length === 1 ? "" : "s"}
      </button>
    </div>
  </Dialog>
{/if}

<style>
  .employee-board { display: inline-flex; align-items: center; white-space: nowrap; gap: .35rem; font-size: .8rem; }
  .cell-link { display: inline-flex; gap: .65rem; align-items: center; }
  .initials {
    display: inline-grid; place-items: center; flex: none; border-radius: 50%;
    height: 2rem; width: 2rem; font-size: .73rem; font-weight: 700;
    background: color-mix(in srgb, var(--ink) 17%, transparent); color: var(--ink);
  }
  :global([data-density="compact"]) .initials { height: 1.5rem; width: 1.5rem; font-size: .65rem; }
  .where-today {
    display: inline-flex;
    flex-wrap: wrap;
    gap: .25rem;
    margin-left: .35rem;
    vertical-align: middle;
  }
  .where-chip {
    display: inline-flex;
    align-items: center;
    gap: .2rem;
    padding: .05rem .4rem;
    border: 1px solid var(--border);
    border-radius: 99px;
    background: var(--surface-2);
    color: var(--text-muted);
    font-size: .7rem;
    font-weight: 600;
    white-space: nowrap;
  }
  th .th-sort {
    font: inherit;
    font-weight: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
    color: inherit;
    background: none;
    border: none;
    box-shadow: none;
    padding: 0;
    min-height: 0;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }
  th .th-sort:hover {
    background: none;
    color: var(--text);
  }
  .sort-arrow {
    font-size: 0.55rem;
    min-width: 0.7rem;
  }
  tbody tr {
    cursor: pointer;
  }
  .table-scroll {
    overflow-x: auto;
    max-width: 100%;
  }
  .employee-table {
    min-width: 46rem;
  }
  .employee-table thead th {
    position: sticky;
    top: 0;
    background: var(--surface);
    z-index: 2;
  }
  .employee-table th:first-child,
  .employee-table td:first-child {
    position: sticky;
    left: 0;
    background: var(--surface);
    z-index: 1;
    box-shadow: 1px 0 0 var(--border);
  }
  .employee-table thead th:first-child {
    z-index: 3;
  }
  .export-group {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: .4rem .7rem .6rem;
    margin: 0 0 .6rem;
  }
  .export-group legend {
    padding: 0 .3rem;
  }
  .group-toggle,
  .col-toggle {
    display: inline-flex;
    align-items: center;
    gap: .4rem;
    font-weight: 400;
    margin: 0;
  }
  .group-toggle {
    font-weight: 700;
  }
  .export-columns {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
    gap: .2rem .8rem;
  }
</style>
