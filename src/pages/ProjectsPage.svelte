<script lang="ts">
  import { recordColor } from "../utils/recordAppearance";
  // Project directory (plan 12.5, 16) with inline add/edit dialog.
  import { app } from "../stores/app.svelte";
  import { ui } from "../stores/ui.svelte";
  import { router } from "../app/router.svelte";
  import ConfirmDialog from "../components/common/ConfirmDialog.svelte";
  import Dialog from "../components/common/Dialog.svelte";
  import EmptyState from "../components/common/EmptyState.svelte";
  import Icon from "../components/common/Icon.svelte";
  import WorkspaceHeader from "../components/common/WorkspaceHeader.svelte";
  import RichTextEditor from "../components/common/RichTextEditor.svelte";
  import RichTextView from "../components/common/RichTextView.svelte";
  import { compareDates, formatDate, formatDateRange, isValidIsoDate, nowTimestamp } from "../utils/dates";
  import { projectProgress } from "../domain/rules/projectProgress";
  import { newId } from "../utils/ids";
  import { mergeProjectEdit } from "../domain/rules/editMerge";
  import { emptyRichText, isRichTextEmpty, normalizeRichText, serializeRichText } from "../utils/richTextDoc";
  import { statusLabel, type Project, type ProjectStatus } from "../domain/models";
  import { humanizeCode } from "../utils/labels";

  let showClosed = $state(ui.projectView.showClosed);
  let search = $state(ui.projectView.search);
  let portfolio = $state(ui.projectView.portfolio);
  let formOpen = $state(false);
  let editing = $state<Project | undefined>(undefined);
  let expandedId = $state(ui.projectView.expandedId);
  $effect(() => { ui.projectView = { portfolio, showClosed, search, expandedId }; });
  let pendingDelete = $state<Project | undefined>(undefined);

  // form fields
  let fName = $state("");
  let fShort = $state("");
  let fDesc = $state(emptyRichText());
  let fStatus = $state<ProjectStatus>("active");
  let fStart = $state("");
  let fEnd = $state("");
  let fLead = $state("");
  let fError = $state("");

  // Snapshot of the values the form opened with, for the unsaved-changes guard.
  let openedSnapshot = $state("");
  function formSnapshot(): string {
    return JSON.stringify([fName, fShort, serializeRichText(fDesc), fStatus, fStart, fEnd, fLead]);
  }

  function openForm(p?: Project) {
    editing = p;
    fName = p?.name ?? "";
    fShort = p?.shortName ?? "";
    fDesc = normalizeRichText(p?.description);
    fStatus = p?.status ?? "active";
    fStart = p?.startDate ?? "";
    fEnd = p?.targetEndDate ?? "";
    fLead = p?.leadEmployeeId ?? "";
    fError = "";
    openedSnapshot = formSnapshot();
    formOpen = true;
  }

  async function save() {
    const name = fName.trim();
    if (!name) {
      fError = "Project name is required.";
      return;
    }
    if ((fStart && !isValidIsoDate(fStart)) || (fEnd && !isValidIsoDate(fEnd))) {
      fError = "Dates must be valid.";
      return;
    }
    if (fStart && fEnd && fEnd < fStart) {
      fError = "Target end date must be on or after the start date.";
      return;
    }
    // Merge over the existing record so fields this form doesn't expose
    // (competency, source system/reference, verification date) survive.
    const record: Project = mergeProjectEdit(
      editing,
      {
        name,
        shortName: fShort,
        description: fDesc,
        status: fStatus,
        startDate: fStart,
        targetEndDate: fEnd,
        leadEmployeeId: fLead
      },
      { id: newId(), now: nowTimestamp() }
    );
    await app.putRecord("projects", record, {
      actionType: editing ? "updated" : "created",
      summary: `${editing ? "Updated" : "Created"} project ${name}`
    });
    formOpen = false;
  }

  let rows = $derived(
    app.projects
      .filter((p) => !p.isArchived && (showClosed || ["proposed", "active", "on_hold"].includes(p.status)))
      .filter(p => !search.trim() || [p.name, p.shortName, app.employeeName(p.leadEmployeeId)].join(" ").toLowerCase().includes(search.trim().toLowerCase()))
      .map((p) => {
        const progress = projectProgress(app.tasks, p.id, app.today);
        return { p, progress, openCount: progress.open, overdueCount: progress.overdue };
      })
      .sort((a, b) => a.p.name.localeCompare(b.p.name))
  );

  function projectTasks(projectId: string) {
    return app.tasks
      .filter((t) => t.projectId === projectId && !t.isArchived)
      .sort((a, b) => ((a.dueDate ?? "9999") < (b.dueDate ?? "9999") ? -1 : 1));
  }

  function toggleFromRow(id: string) {
    // Don't hijack a click the user made to select and copy text.
    if (window.getSelection()?.toString()) return;
    toggleExpanded(id);
  }

  function toggleExpanded(id: string) {
    expandedId = expandedId === id ? undefined : id;
  }

  // Deep link (global search): #/projects/<id> expands that project's tasks,
  // including closed projects hidden by the default filter. One-shot.
  $effect(() => {
    const id = router.current.param;
    if (!id) return;
    const project = app.projects.find((p) => p.id === id && !p.isArchived);
    if (!project) return;
    if (!["proposed", "active", "on_hold"].includes(project.status)) showClosed = true;
    expandedId = id;
    search = "";
    requestAnimationFrame(() => document.getElementById("project-" + id)?.scrollIntoView({ block: "center" }));
    router.go("projects");
  });

  function requestDelete(p: Project) {
    pendingDelete = p;
  }

  function deleteMessage(p: Project): string {
    const counts = app.projectLinkedRecordCounts(p.id);
    const linked: [number, string][] = [
      [counts.tasks, "task(s)"],
      [counts.meetingNotes, "meeting note(s)"],
      [counts.quickNotes, "general note(s)"],
      [counts.performanceInputs, "performance input(s)"],
      [counts.recurringSchedules, "recurring task schedule(s)"],
      [counts.travelRecords, "trip(s)"]
    ];
    const parts = linked.filter(([n]) => n > 0).map(([n, label]) => `${n} ${label}`);
    let message = `Permanently delete project "${p.name}"?`;
    if (parts.length) message += ` ${parts.join(", ")} will be kept but no longer linked to this project.`;
    message += " This cannot be undone.";
    return message;
  }

  async function deleteProject(p: Project) {
    await app.deleteProject(p);
    if (editing?.id === p.id) {
      formOpen = false;
      editing = undefined;
    }
    if (expandedId === p.id) expandedId = undefined;
    pendingDelete = undefined;
  }
</script>

{#snippet details(project: Project)}
  {@const tasks = projectTasks(project.id)}
  {@const meetings = app.meetingNotes.filter(m => !m.isArchived && m.projectId === project.id)}
  {#if !isRichTextEmpty(project.description)}<RichTextView value={project.description} compact />{/if}
  {#if !tasks.length}<p class="muted small">No tasks in this project.</p>{/if}
  {#each tasks as t (t.id)}
    <button type="button" class="detail-link" onclick={() => ui.openTaskDetail(t.id)}>
      <Icon name="board" size={16} />
      <span>{t.title}<small>{statusLabel(t.status)}{t.dueDate ? " · " + formatDate(t.dueDate) : ""}{t.employeeId ? " · " + app.employeeName(t.employeeId) : ""}</small></span>
    </button>
  {/each}
  {#each meetings as meeting (meeting.id)}
    <button type="button" class="detail-link" onclick={() => router.go("meetings", meeting.id)}>
      <Icon name="meetings" size={16} />
      <span>{meeting.title}<small>Meeting · {formatDate(meeting.meetingDate)}</small></span>
    </button>
  {/each}
{/snippet}

<div class="page">
  <WorkspaceHeader title="Projects" section="Work" panoramic>
    {#snippet meta()}
      <div class="view-toggle" role="group" aria-label="Project view">
        <button type="button" class:active={portfolio} aria-pressed={portfolio} onclick={() => (portfolio = true)}><Icon name="projects" size={16} /> Portfolio</button>
        <button type="button" class:active={!portfolio} aria-pressed={!portfolio} onclick={() => (portfolio = false)}><Icon name="list" size={16} /> List</button>
      </div>
    {/snippet}
    {#snippet actions()}
      <button type="button" class="primary" onclick={() => openForm()}>+ Add Project</button>
    {/snippet}
  </WorkspaceHeader>
  <div class="toolbar record-toolbar">
    <input type="search" aria-label="Search projects" placeholder="Search projects or leads" bind:value={search} />
    <label class="inline-toggle">
      <input type="checkbox" bind:checked={showClosed} /> Show complete and cancelled
    </label>
    <span class="spacer"></span>
    <span class="result-count">{rows.length} shown</span>
  </div>

  {#if rows.length === 0}
    <EmptyState message={search ? "No matching projects." : "No projects."} hint={search ? "Try a different name or show closed projects." : "Add a project to group related work."} />
  {:else if portfolio}
    <div class="portfolio">
      {#each rows as r (r.p.id)}
        {@const p = r.p}
        {@const next = r.progress.nextDue && app.tasks.find(t => t.projectId === p.id && !t.isArchived && t.status !== "complete" && t.status !== "cancelled" && t.dueDate === r.progress.nextDue)}
        <article id={"project-" + p.id} class="card" data-tone={recordColor(p.id)} class:expanded={expandedId === p.id}>
          <div class="project-heading">
            <span class="folder"><Icon name="projects" size={21} /></span>
            <span class="badge project-status-{p.status}">{humanizeCode(p.status)}</span>
            <button type="button" class="icon-btn" aria-label={"Edit " + p.name} title="Edit project" onclick={() => openForm(p)}><Icon name="edit" size={16} /></button>
          </div>
          <h2>{p.name} {#if p.shortName}<small>{p.shortName}</small>{/if}</h2>
          <div class="owner">
            {#if p.leadEmployeeId}
              <button class="link" type="button" onclick={() => router.go("employees", p.leadEmployeeId)}>{app.employeeName(p.leadEmployeeId)}</button>
            {:else}No lead{/if}
            {#if p.targetEndDate} · Target {formatDate(p.targetEndDate)}{/if}
          </div>
          <div class="totals">
            <span>{r.openCount} open</span>
            {#if r.overdueCount}<span class="late">{r.overdueCount} overdue</span>{/if}
            <span>{r.progress.done} of {r.progress.total} done</span>
          </div>
          <progress max={r.progress.total || 1} value={r.progress.done} aria-label={p.name + " task progress"}></progress>
          <div class="next">
            <span>Next due</span>
            {#if next}
              <button type="button" class="link" title={next.title} onclick={() => ui.openTaskDetail(next.id)}>{next.title}</button>
              <strong>{formatDateRange(next.dueDate!, undefined, { withYear: next.dueDate?.slice(0, 4) !== app.today.slice(0, 4) })}</strong>
            {:else}<span>No upcoming deadlines</span>{/if}
          </div>
          <div class="portfolio-actions">
            <button class="open-board" type="button" onclick={() => ui.showOnBoard({ project: p.id })}><Icon name="board" size={16} /> Open board</button>
            <button type="button" class="icon-btn" title="Add task" aria-label={"Add task to " + p.name} onclick={() => ui.openNewTask({ projectId: p.id })}><Icon name="plus" size={18} /></button>
            <button class="link disclosure-link" type="button" aria-expanded={expandedId === p.id} onclick={() => toggleExpanded(p.id)}>
              Details <Icon name="chevron" size={14} />
            </button>
          </div>
          {#if expandedId === p.id}
            <div class="project-details">
              {#if p.startDate}<small>Started {formatDate(p.startDate)}</small>{/if}
              {@render details(p)}
            </div>
          {/if}
        </article>
      {/each}
    </div>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="table-scroll" role="region" aria-label="Projects" tabindex="0">
    <table class="data">
      <thead>
        <tr><th>Project</th><th>Status</th><th>Start</th><th>Target end</th><th>Lead</th><th>Progress</th><th>Next due</th><th>Open</th><th>Overdue</th><th></th></tr>
      </thead>
      <tbody>
        {#each rows as r (r.p.id)}
          <!-- Row click toggles the detail (grammar: click = read); the name button opens edit. -->
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
          <tr id={"project-" + r.p.id} class="row-clickable" class:row-open={expandedId === r.p.id} onclick={() => toggleFromRow(r.p.id)}>
            <td>
              <span class="project-name">
                <button
                  type="button"
                  class="disclosure"
                  class:open={expandedId === r.p.id}
                  aria-expanded={expandedId === r.p.id}
                  aria-label={expandedId === r.p.id ? `Hide details for ${r.p.name}` : `Show details for ${r.p.name}`}
                  onclick={(ev) => {
                    ev.stopPropagation();
                    toggleExpanded(r.p.id);
                  }}><Icon name="chevron" size={13} /></button
                >
                <button
                  type="button"
                  class="link cell-link"
                  onclick={(ev) => {
                    ev.stopPropagation();
                    openForm(r.p);
                  }}>{r.p.name}{r.p.shortName ? ` (${r.p.shortName})` : ""}</button
                >
              </span>
            </td>
            <td><span class="badge project-status-{r.p.status}">{humanizeCode(r.p.status)}</span></td>
            <td class="date-cell">{formatDate(r.p.startDate)}</td>
            <td class="date-cell">{formatDate(r.p.targetEndDate)}</td>
            <td>{app.employeeName(r.p.leadEmployeeId)}</td>
            <td class="progress-cell">
              {#if r.progress.total > 0}
                <progress max={r.progress.total} value={r.progress.done} aria-label={`${r.p.name}: ${r.progress.done} of ${r.progress.total} tasks done`}></progress>
                <span class="small">{r.progress.done} of {r.progress.total} done</span>
              {:else}
                <span class="muted small">No tasks</span>
              {/if}
            </td>
            <td class="date-cell">{formatDate(r.progress.nextDue)}</td>
            <td>{r.openCount}</td>
            <td>{#if r.overdueCount}<span class="badge overdue">{r.overdueCount}</span>{:else}0{/if}</td>
            <td style="white-space:nowrap">
              <div class="row-actions">
                <button type="button" class="icon-btn" title="Open board" aria-label={"Open board for " + r.p.name}
                  onclick={(e) => { e.stopPropagation(); ui.showOnBoard({ project: r.p.id }); }}><Icon name="board" size={17} /></button>
                <button
                  type="button"
                  onclick={(ev) => {
                    ev.stopPropagation();
                    ui.openNewTask({ projectId: r.p.id });
                  }}>Add task</button
                >
                <button
                  type="button"
                  class="icon-btn danger"
                  aria-label="Delete project"
                  title="Delete"
                  onclick={(ev) => {
                    ev.stopPropagation();
                    requestDelete(r.p);
                  }}><Icon name="trash" size={16} /></button
                >
              </div>
            </td>
          </tr>
          {#if expandedId === r.p.id}
            <tr class="detail-row">
              <td colspan="10">
                {@render details(r.p)}
              </td>
            </tr>
          {/if}
        {/each}
      </tbody>
    </table>
    </div>
  {/if}
</div>

<style>
  .portfolio { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(21rem, 100%), 1fr)); gap: 1rem; align-items: start; }
  .portfolio article {
    min-width: 0; padding: 1.2rem; --hue: var(--ink);
    background: linear-gradient(155deg, color-mix(in srgb, var(--ink) 9%, transparent), transparent 46%), var(--surface);
  }
  .portfolio .expanded { border-color: var(--accent); }
  .project-heading, .totals, .next, .portfolio-actions, .open-board, .disclosure-link, .detail-link { display: flex; align-items: center; gap: .5rem; }
  .folder { display: grid; place-items: center; margin-right: auto; width: 2.4rem; height: 2.4rem; border-radius: 10px; color: var(--hue); background: color-mix(in srgb, var(--hue) 14%, transparent); }
  .portfolio h2 { margin: 1rem 0 .2rem; font-size: 1.04rem; font-weight: 620; overflow-wrap: anywhere; }
  small, .owner, .totals, .next { color: var(--text-muted); font-weight: 450; font-size: .8rem; }
  .owner .link { padding-inline: 0; }
  .totals { margin-top: 1.25rem; }
  .totals span:first-child { color: var(--text); font-weight: 600; }
  .totals span:last-child { margin-left: auto; }
  .late { color: var(--danger); }
  .portfolio progress { width: 100%; height: .36rem; margin: .45rem 0 .8rem; appearance: none; border-radius: .5rem; overflow: hidden; border: none; }
  .portfolio progress::-webkit-progress-bar { background: var(--surface-2); }
  .portfolio progress::-webkit-progress-value { background: var(--hue); }
  .next { min-height: 2rem; white-space: nowrap; }
  .next .link { color: var(--text); min-width: 0; text-overflow: ellipsis; overflow: hidden; padding-inline: 0; }
  .next strong { margin-left: auto; }
  .portfolio-actions { border-top: 1px solid var(--border); padding-top: .9rem; margin-top: .9rem; font-size: .83rem; }
  .open-board { padding-inline: .65rem; color: var(--accent); background: var(--accent-soft); border: 0; box-shadow: none; }
  .open-board:hover { background: var(--surface-2); }
  .disclosure-link { margin-left: auto; color: var(--text-muted); }
  .expanded .disclosure-link :global(svg) { transform: rotate(90deg); }
  .project-details { padding-top: .8rem; }
  .detail-link { text-align: left; border: 0; box-shadow: none; width: 100%; margin-top: .45rem; padding: .6rem; background: var(--surface-2); font-size: .83rem; overflow-wrap: anywhere; }
  .detail-link:hover { color: var(--accent); }
  .detail-link :global(svg) { flex: none; color: var(--text-muted); }
  .detail-link small { display: block; font-size: .76rem; }
  .progress-cell { white-space: nowrap; }
  .progress-cell progress {
    width: 4.5rem;
    height: .45rem;
    margin-right: .4rem;
    vertical-align: middle;
    accent-color: var(--accent);
  }
  .row-actions {
    display: flex;
    align-items: center;
    gap: .5rem;
    justify-content: flex-end;
    flex-wrap: wrap;
  }
  .project-status-active {
    background: var(--success-bg);
    color: var(--success-fg);
  }
  .project-status-on_hold {
    background: var(--duesoon-bg);
    color: var(--duesoon-fg);
  }
  .project-name {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
</style>

{#if formOpen}
  <Dialog
    title={editing ? "Edit Project" : "Add Project"}
    onclose={() => (formOpen = false)}
    unsavedGuard={() => formSnapshot() !== openedSnapshot}
  >
    <form
      onsubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <label for="pf-name">Name <span class="req">*</span></label>
      <input id="pf-name" type="text" bind:value={fName} maxlength="200" style="width:100%" />
      {#if fError}<div class="field-error" role="alert">{fError}</div>{/if}
      <div class="form-grid">
        <div>
          <label for="pf-short">Short name</label>
          <input id="pf-short" type="text" bind:value={fShort} maxlength="50" style="width:100%" />
        </div>
        <div>
          <label for="pf-status">Status</label>
          <select id="pf-status" bind:value={fStatus} style="width:100%">
            {#each ["proposed", "active", "on_hold", "complete", "cancelled"] as s (s)}
              <option value={s}>{humanizeCode(s)}</option>
            {/each}
          </select>
        </div>
        <div>
          <label for="pf-start">Start date</label>
          <input id="pf-start" type="date" bind:value={fStart} style="width:100%" />
        </div>
        <div>
          <label for="pf-end">Target end</label>
          <input id="pf-end" type="date" bind:value={fEnd} style="width:100%" />
        </div>
      </div>
      <label for="pf-lead">Lead</label>
      <select id="pf-lead" bind:value={fLead} style="width:100%">
        <option value="">(none)</option>
        {#each app.activeEmployees as e (e.id)}<option value={e.id}>{e.displayName}</option>{/each}
      </select>
      <label for="pf-desc">Description</label>
      <RichTextEditor id="pf-desc" bind:value={fDesc} rows={3} maxlength={10000} ariaLabel="Project description" />
      <div class="dialog-actions">
        {#if editing}
          <button type="button" class="icon-btn danger" aria-label="Delete project" title="Delete" onclick={() => requestDelete(editing!)}><Icon name="trash" size={17} /></button>
        {/if}
        <span class="spacer"></span>
        <button type="button" onclick={() => (formOpen = false)}>Cancel</button>
        <button type="submit" class="primary">Save</button>
      </div>
    </form>
  </Dialog>
{/if}

{#if pendingDelete}
  <ConfirmDialog
    title="Delete project"
    message={deleteMessage(pendingDelete)}
    confirmLabel="Delete project"
    danger
    onconfirm={() => void deleteProject(pendingDelete!)}
    oncancel={() => (pendingDelete = undefined)}
  />
{/if}
