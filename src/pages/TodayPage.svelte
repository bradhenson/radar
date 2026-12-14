<script lang="ts">
  // Today / Attention dashboard (plan section 12.1). Every row states why it
  // appears and offers snooze plus a relevant quick action.
  import { app } from "../stores/app.svelte";
  import { ui } from "../stores/ui.svelte";
  import { router } from "../app/router.svelte";
  import EmptyState from "../components/common/EmptyState.svelte";
  import Icon from "../components/common/Icon.svelte";
  import type { AttentionItem } from "../domain/rules/attention";
  import WeekPlanner from "../components/board/WeekPlanner.svelte";
  import { plannerWeek, type AgendaItem } from "../domain/rules/planner";
  import { addDays, formatDate, formatLongDate } from "../utils/dates";
  import WorkspaceHeader from "../components/common/WorkspaceHeader.svelte";

  let overdueCount = $derived(app.attention.filter((i) => i.reasonCode === "overdue").length);
  let dueTodayCount = $derived(app.attention.filter((i) => i.reasonCode === "due_today").length);
  let dueSoonCount = $derived(app.attention.filter((i) => i.reasonCode === "due_soon").length);
  let waitingCount = $derived(app.attention.filter((i) => i.reasonCode === "waiting_too_long").length);
  let trainingCount = $derived(app.attention.filter((i) => i.reasonCode.startsWith("training")).length);

  // Filters: severity chips plus reason filters from the summary cards.
  type SeverityFilter = typeof ui.todayView.severity;
  type ReasonFilter = typeof ui.todayView.reason;
  const SEVERITY_FILTERS: { value: SeverityFilter; label: string }[] = [
    { value: "", label: "All" },
    { value: "critical", label: "Critical" },
    { value: "high", label: "High" },
    { value: "medium", label: "Medium" },
    { value: "low", label: "Low" },
    { value: "info", label: "Info" }
  ];
  let severityFilter = $state<SeverityFilter>(ui.todayView.severity);
  let reasonFilter = $state<ReasonFilter>(ui.todayView.reason);
  let agenda = $state(ui.todayView.agenda);
  $effect(() => { ui.todayView = { severity: severityFilter, reason: reasonFilter, agenda }; });

  let metrics = $derived<{ value: ReasonFilter; label: string; count: number; icon: string; tone: string }[]>([
    { value: "overdue", label: "Overdue", count: overdueCount, icon: "alert", tone: "danger" },
    { value: "due_today", label: "Due today", count: dueTodayCount, icon: "today", tone: "warning" },
    { value: "due_soon", label: "Due soon", count: dueSoonCount, icon: "clock", tone: "accent" },
    { value: "waiting_too_long", label: "Waiting too long", count: waitingCount, icon: "pause", tone: "violet" },
    { value: "training", label: "Training alerts", count: trainingCount, icon: "training", tone: "success" }
  ]);

  function severityCount(value: SeverityFilter): number {
    return value === "" ? app.attention.length : app.attention.filter((i) => i.severity === value).length;
  }

  function toggleReasonFilter(value: ReasonFilter) {
    agenda = false;
    reasonFilter = reasonFilter === value ? "" : value;
  }

  function matchesFilters(i: AttentionItem): boolean {
    if (severityFilter && i.severity !== severityFilter) return false;
    if (reasonFilter === "training") return i.reasonCode.startsWith("training");
    if (reasonFilter) return i.reasonCode === reasonFilter;
    return true;
  }

  let filteredAttention = $derived(app.attention.filter(matchesFilters));
  let anyAttentionFilter = $derived(Boolean(severityFilter || reasonFilter));

  let taskItems = $derived(filteredAttention.filter((i) => i.entityType === "task"));
  let peopleItems = $derived(filteredAttention.filter((i) => i.entityType === "employee"));
  let otherItems = $derived(filteredAttention.filter((i) => !["task", "employee"].includes(i.entityType)));

  // Collapsible groups with a top-N cut so one noisy category can't bury the rest.
  const GROUP_LIMIT = 8;
  let collapsedGroups = $state<Record<string, boolean>>({});
  let expandedGroups = $state<Record<string, boolean>>({});
  let groups = $derived([
    { key: "tasks", title: "Tasks", items: taskItems },
    { key: "people", title: "Employees", items: peopleItems },
    { key: "other", title: "Team and system", items: otherItems }
  ]);

  let upcoming = $derived(agenda ? [...plannerWeek(app, app.today), ...plannerWeek(app, addDays(app.today, 7))]
    .filter(day => day.items.length) : []);

  function openEvent(item: AgendaItem) {
    if (item.kind === "task") ui.openTaskDetail(item.id);
    else router.go(item.kind, item.id);
  }

  // Deep-link straight to the record: list pages open the matching edit
  // dialog when given an id parameter.
  function open(item: AttentionItem) {
    if (item.entityType === "task") ui.openTaskDetail(item.entityId);
    else if (item.entityType === "employee") router.go("employees", item.entityId);
    else if (item.entityType === "training") {
      const requirement = item.employeeId
        ? app.trainingStatusList.find(r => r.employee.id === item.employeeId &&
            (r.record?.id === item.entityId || r.requirement.id + ":" + r.employee.id === item.entityId))?.requirement.id
        : item.entityId;
      router.go("training", requirement && item.employeeId ? item.employeeId + "~" + requirement : requirement);
    }
    else if (item.entityType === "leave") router.go("leave", item.entityId);
    else if (item.entityType === "telework") router.go("telework", item.entityId);
    else if (item.entityType === "travel") router.go("travel", item.entityId);
    else if (item.entityType === "award") router.go("awards", item.entityId);
    else if (item.entityType === "system") router.go("settings");
  }

  async function snooze(item: AttentionItem, days: number) {
    await app.snoozeAttention(item, addDays(app.today, days));
    app.toast(`Snoozed until ${formatDate(addDays(app.today, days))}`);
  }

  const SEVERITY_LABEL: Record<string, string> = {
    critical: "Critical",
    high: "High",
    medium: "Medium",
    low: "Low",
    info: "Info"
  };
</script>

<div class="page today-page">
  <WorkspaceHeader title="Today" section="Work" panoramic>
    {#snippet meta()}<span>{formatLongDate(app.today)}</span>{/snippet}
    {#snippet actions()}
      <button type="button" onclick={() => (ui.quickNoteOpen = true)}><Icon name="notes" size={16} /> Quick Note</button>
      <button type="button" class="primary" onclick={() => (ui.quickAddOpen = true)}><Icon name="plus" size={17} /> Quick Add</button>
    {/snippet}
  </WorkspaceHeader>
  <div class="metrics" role="group" aria-label="Quick attention filters">
    {#each metrics as metric (metric.value)}
      <button type="button" style:--tone={"var(--" + metric.tone + ")"}
        aria-pressed={!agenda && reasonFilter === metric.value} onclick={() => toggleReasonFilter(metric.value)}>
        <span class="metric-icon"><Icon name={metric.icon} size={21} /></span>
        <span><strong>{metric.count}</strong>{metric.label}</span>
      </button>
    {/each}
  </div>

  <div class="brief">
    <div class="feed">
      <div class="feed-controls">
        <div class="view-toggle" role="group" aria-label="Today view">
          <button type="button" class:active={!agenda} aria-pressed={!agenda} onclick={() => (agenda = false)}>
            <Icon name="list" size={16} /> Attention
          </button>
          <button type="button" class:active={agenda} aria-pressed={agenda} onclick={() => (agenda = true)}>
            <Icon name="calendar" size={16} /> Next 14 days
          </button>
        </div>
        {#if !agenda}
          {#if anyAttentionFilter}
            <button type="button" class="link small" onclick={() => { severityFilter = ""; reasonFilter = ""; }}>Clear filters</button>
          {/if}
          <select bind:value={severityFilter} aria-label="Filter by severity">
            {#each SEVERITY_FILTERS as f (f.value)}
              <option value={f.value}>{f.value ? f.label : "All severities"} ({severityCount(f.value)})</option>
            {/each}
          </select>
        {/if}
      </div>
      {#if agenda}
        {#each upcoming as day (day.date)}
          <section class="group">
            <h2 class="agenda-heading">{formatLongDate(day.date)}<span class="badge">{day.items.length}</span></h2>
            {#each day.items as event}
              <button type="button" class="agenda-row" onclick={() => openEvent(event)}>
                <Icon name={event.kind === "task" ? "board" : event.kind} size={17} />
                <span>{event.title}</span>
                <small>{event.detail}{event.employeeId ? " · " + app.employeeName(event.employeeId) : ""}</small>
                <Icon name="chevron" size={15} />
              </button>
            {/each}
          </section>
        {:else}
          <EmptyState message="Nothing scheduled in the next two weeks." />
        {/each}
      {:else if app.attention.length === 0}
        <EmptyState message="Nothing needs attention right now."
          hint={app.tasks.length === 0 ? "Create a task or load sample data from Settings to explore." : "Review the board for planned work."} />
      {:else if !filteredAttention.length}
        <EmptyState message="No attention items match these filters." hint="Clear filters to see all items." />
      {:else}
        {#each groups as group (group.key)}
          {#if group.items.length}
            {@const showAll = expandedGroups[group.key] || group.items.length <= GROUP_LIMIT}
            {@const shown = showAll ? group.items : group.items.slice(0, GROUP_LIMIT)}
            <section class="group">
              <h2>
                <button type="button" class="heading" aria-expanded={!collapsedGroups[group.key]}
                  onclick={() => (collapsedGroups[group.key] = !collapsedGroups[group.key])}>
                  <span class="caret"><Icon name="chevron" size={15} /></span>
                  {group.title} <span class="badge">{group.items.length}</span>
                </button>
              </h2>
              {#if !collapsedGroups[group.key]}
                {#each shown as item (item.entityType + item.entityId + item.reasonCode)}
                  <div class="entry">
                    <div class="reason" data-level={item.severity}>
                      <strong>{SEVERITY_LABEL[item.severity]}</strong>
                      <span>{item.reasonText}</span>
                    </div>
                    <div class="item">
                      <button type="button" class="link cell-link" onclick={() => open(item)}>{item.title}</button>
                      {#if item.employeeId && item.entityType === "task"}
                        <button class="link employee" type="button" onclick={() => router.go("employees", item.employeeId)}>{app.employeeName(item.employeeId)}</button>
                      {/if}
                      <div>{item.suggestedAction}</div>
                    </div>
                    <div class="actions">
                      {#if item.entityType === "task"}
                        <button type="button" class="icon-btn locate" aria-label={"Show on board · " + item.title} title="Show on board"
                          onclick={() => ui.showOnBoard({ taskId: item.entityId })}><Icon name="board" size={17} /></button>
                      {:else}
                        <button type="button" class="icon-btn" title="Open" aria-label={"Open " + item.title} onclick={() => open(item)}><Icon name="arrow" size={16} /></button>
                      {/if}
                      <span class="snooze">
                        <button type="button" title="Snooze for one day" aria-label={"Snooze one day · " + item.title} onclick={() => void snooze(item, 1)}>
                          <Icon name="clock" size={14} /> 1d
                        </button>
                        <button type="button" title="Snooze for one week" aria-label={"Snooze one week · " + item.title} onclick={() => void snooze(item, 7)}>1w</button>
                      </span>
                    </div>
                  </div>
                {/each}
                {#if !showAll}
                  <button type="button" class="link show-all" onclick={() => (expandedGroups[group.key] = true)}>Show all {group.items.length} items</button>
                {/if}
              {/if}
            </section>
          {/if}
        {/each}
      {/if}
    </div>
    <div class="side">
      <WeekPlanner />
      <div class="shortcuts" role="group" aria-label="Shortcuts">
        <button type="button" class="link" onclick={() => ui.openNewTask()}>New task</button>
        <button type="button" class="link" onclick={() => (ui.performanceFormPrefill = {})}>Performance input</button>
        <button type="button" class="link" onclick={() => router.go("training")}>Training</button>
        <button type="button" class="link" onclick={() => router.go("leave")}>Leave</button>
        <button type="button" class="link" onclick={() => router.go("telework")}>Telework</button>
        <button type="button" class="link" onclick={() => router.go("meetings")}>Meeting notes</button>
      </div>
    </div>
  </div>
</div>

<style>
  .today-page :global(.workspace-actions button), .feed-controls, .heading, .agenda-heading, .actions, .snooze, .snooze button {
    display: flex; align-items: center; gap: .5rem;
  }
  .metrics { display: grid; gap: .85rem; grid-template-columns: repeat(5, minmax(0, 1fr)); margin: 1.25rem 0 1.5rem; }
  .metrics button { display: flex; align-items: center; gap: .9rem; text-align: left; font-size: .8rem; color: var(--text-muted);
    padding: 1rem; border: 1px solid var(--border); border-radius: var(--radius-lg); }
  .metrics button:hover, .metrics button[aria-pressed="true"] {
    border-color: var(--tone); background: color-mix(in srgb, var(--tone) 9%, var(--surface));
  }
  .metrics button[aria-pressed="true"] { box-shadow: inset 0 -3px var(--tone); }
  .metrics strong { display: block; color: var(--text); font-size: 1.6rem; font-weight: 640; line-height: 1.15; margin-bottom: .15rem; }
  .metric-icon { display: grid; place-items: center; width: 2.65rem; height: 2.65rem; flex: none; border-radius: 12px;
    background: color-mix(in srgb, var(--tone) 13%, transparent); color: var(--tone); }
  .brief { display: grid; grid-template-columns: minmax(0, 1fr) clamp(18rem, 24vw, 23rem); align-items: start; gap: 1.35rem; }
  .feed-controls { flex-wrap: wrap; margin-bottom: 1rem; }
  .feed-controls select { margin-left: auto; font-size: .82rem; }
  .side { min-width: 0; }
  .shortcuts { display: flex; flex-wrap: wrap; gap: .3rem; font-size: .78rem; padding: .8rem .3rem; }
  .group { overflow: hidden; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg); box-shadow: var(--shadow); margin-bottom: 1rem; }
  h2 { margin: 0; font-size: .95rem; }
  .heading, .agenda-heading { padding: .85rem 1rem; width: 100%; border: 0; border-radius: 0; box-shadow: none; font-weight: 630; background: color-mix(in srgb, var(--surface-2) 50%, transparent); }
  .heading:focus-visible, .agenda-row:focus-visible { outline-offset: -3px; }
  .caret { display: flex; color: var(--text-muted); }
  .heading[aria-expanded="true"] .caret { transform: rotate(90deg); }
  .entry, .agenda-row { display: grid; align-items: center; gap: 1rem; grid-template-columns: minmax(8rem, 23%) minmax(0, 1fr) auto;
    padding: .85rem 1.1rem; border-top: 1px solid var(--border); overflow-wrap: anywhere; }
  .entry:hover, .agenda-row:hover { background: color-mix(in srgb, var(--accent-soft) 32%, transparent); }
  .reason, .item, .agenda-row small { font-size: .78rem; color: var(--text-muted); }
  .reason strong { display: block; margin-bottom: .12rem; font-weight: 600; }
  .reason[data-level="medium"] strong { color: var(--warning); }
  .reason[data-level="critical"] strong, .reason[data-level="high"] strong { color: var(--danger); }
  .item .cell-link { font-size: .9rem; font-weight: 600; padding: 0; margin: 0 .3rem .15rem 0; }
  .employee { font-size: .78rem; }
  .agenda-row { grid-template-columns: auto minmax(0, 1fr) auto auto; background: none; text-align: left; border-radius: 0; width: 100%;
    border-inline: 0; border-bottom: 0; box-shadow: none; }
  .agenda-row :global(svg) { color: var(--accent); }
  .snooze { gap: 0; border: 1px solid var(--border); border-radius: 7px; }
  .snooze button { min-height: 1.85rem; font-size: .76rem; color: var(--text-muted); box-shadow: none; border: 0; padding: .25rem .5rem; gap: .25rem; background: transparent; }
  .snooze button + button { border-left: 1px solid var(--border); border-radius: 0 7px 7px 0; }
  .snooze button:hover { background: var(--surface-2); color: var(--text); }
  .show-all { margin: .65rem .85rem; font-size: .82rem; }
  :global(:root[data-density="compact"]) .entry { padding-block: .45rem; }
  @media (max-width: 1250px) {
    .metrics button { gap: .55rem; padding: .75rem; }
    .metric-icon { width: 2.1rem; height: 2.1rem; }
    .entry { gap: .6rem; padding: .7rem; }
  }
  @media (max-width: 1130px) {
    .brief { grid-template-columns: minmax(0, 1fr); }
    .metrics { grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr)); gap: .5rem; }
  }
  @media (max-width: 630px) {
    .entry, .agenda-row { grid-template-columns: 1fr; }
    .agenda-row :global(svg) { display: none; }
    .reason strong { display: inline; margin-right: .5rem; }
    .actions { justify-content: flex-end; }
  }
</style>
