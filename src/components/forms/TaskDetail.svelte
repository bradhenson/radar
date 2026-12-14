<script lang="ts">
  // Full task editor with notes, checklist, and activity (plan 12.2, 14).
  import FormPage from "../common/FormPage.svelte";
  import Icon from "../common/Icon.svelte";
  import RichTextEditor from "../common/RichTextEditor.svelte";
  import RichTextView from "../common/RichTextView.svelte";
  import { app } from "../../stores/app.svelte";
  import { ui } from "../../stores/ui.svelte";
  import {
    TASK_PRIORITIES,
    TASK_STATUSES,
    statusLabel,
    type Task
  } from "../../domain/models";
  import { formatTimestamp, isValidIsoDate, nowTimestamp } from "../../utils/dates";
  import { newId } from "../../utils/ids";
  import { emptyRichText, isRichTextEmpty, normalizeRichText } from "../../utils/richTextDoc";
  import { orderForAppend } from "../../domain/rules/boardOrder";

  let {
    task,
    defaults = {},
    onclose
  }: { task?: Task; defaults?: Partial<Task>; onclose?: () => void } = $props();

  function getInitialTask(): Task {
    return task ?? app.createTask({ ...defaults, title: defaults.title ?? "" });
  }

  function hasExistingTask(): boolean {
    return task !== undefined;
  }

  const initialTask = getInitialTask();
  const isNewTask = !hasExistingTask();

  // Editable copy; persisted on Save.
  let draft = $state({
    ...initialTask,
    description: normalizeRichText(initialTask.description),
    tags: [...initialTask.tags]
  });
  let tagsText = $state(initialTask.tags.join(", "));
  let newNote = $state(emptyRichText());
  let newChecklistItem = $state("");
  let error = $state("");
  let saving = $state(false);
  let deleting = $state(false);

  let notes = $derived(
    isNewTask ? [] : app.taskNotes.filter((n) => n.taskId === initialTask.id).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  );
  let checklist = $derived(
    isNewTask ? [] : app.checklistItems.filter((c) => c.taskId === initialTask.id).sort((a, b) => a.order - b.order)
  );
  let activity = $derived(
    isNewTask
      ? []
      : app.activityEntries
          .filter((a) => a.entityType === "tasks" && a.entityId === initialTask.id)
          .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1))
          .slice(0, 15)
  );

  type EditableTaskFields = ReturnType<typeof editableFieldsFromDraft>;
  type EditableTaskField = keyof EditableTaskFields;

  let closedExplicitly = false;

  function close() {
    closedExplicitly = true;
    if (onclose) onclose();
    else ui.detailTaskId = undefined;
  }

  // The editor replaces the routed page rather than blocking it, so it can
  // unmount without an explicit close — e.g. sidebar navigation dismisses it.
  // Persist edits on the way out; a blank title falls back to the existing
  // one so validation can't discard the other changes.
  $effect(() => {
    return () => {
      if (closedExplicitly || isNewTask) return;
      if (!draft.title.trim()) draft.title = initialTask.title;
      if (!hasUnsavedChanges) return;
      void save(false);
    };
  });

  function normalizedTags(): string[] {
    return tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 20);
  }

  function editableFieldsFromDraft() {
    return {
      title: draft.title.trim(),
      description: isRichTextEmpty(draft.description) ? undefined : draft.description,
      status: draft.status,
      boardColumnId: draft.boardColumnId || app.defaultBoardColumnId(),
      priority: draft.priority,
      employeeId: draft.employeeId || undefined,
      projectId: draft.projectId || undefined,
      dueDate: draft.dueDate || undefined,
      startDate: draft.startDate || undefined,
      reminderDate: draft.reminderDate || undefined,
      showOnCard: draft.showOnCard,
      tags: normalizedTags()
    };
  }

  function editableFieldsFromTask(t: Task) {
    return {
      title: t.title.trim(),
      description: isRichTextEmpty(t.description) ? undefined : normalizeRichText(t.description),
      status: t.status,
      boardColumnId: app.taskBoardColumnId(t),
      priority: t.priority,
      employeeId: t.employeeId || undefined,
      projectId: t.projectId || undefined,
      dueDate: t.dueDate || undefined,
      startDate: t.startDate || undefined,
      reminderDate: t.reminderDate || undefined,
      showOnCard: t.showOnCard,
      tags: [...t.tags]
    };
  }

  let hasUnsavedChanges = $derived(
    JSON.stringify(editableFieldsFromDraft()) !== JSON.stringify(editableFieldsFromTask(initialTask))
  );

  function validateDraft(fields: ReturnType<typeof editableFieldsFromDraft>): boolean {
    if (!fields.title) {
      error = "Title is required.";
      return false;
    }
    for (const [label, v] of [
      ["Due date", fields.dueDate],
      ["Start date", fields.startDate],
      ["Reminder date", fields.reminderDate]
    ] as const) {
      if (v && !isValidIsoDate(v)) {
        error = `${label} is not a valid date.`;
        return false;
      }
    }
    if (fields.startDate && fields.dueDate && fields.dueDate < fields.startDate) {
      error = "Due date must be on or after the start date.";
      return false;
    }
    error = "";
    return true;
  }

  function fieldChanged(a: EditableTaskFields[EditableTaskField], b: EditableTaskFields[EditableTaskField]): boolean {
    return Array.isArray(a) && Array.isArray(b) ? a.join("\u0000") !== b.join("\u0000") : a !== b;
  }

  const FIELD_LABELS: Record<EditableTaskField, string> = {
    title: "title",
    description: "description",
    status: "status",
    boardColumnId: "board column",
    priority: "priority",
    employeeId: "employee",
    projectId: "project",
    dueDate: "due date",
    startDate: "start date",
    reminderDate: "reminder date",
    showOnCard: "show on card",
    tags: "tags"
  };

  function listFieldLabels(fields: EditableTaskField[]): string {
    const labels = fields.map((field) => FIELD_LABELS[field]);
    if (labels.length === 0) return "";
    if (labels.length === 1) return labels[0]!;
    if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
    return `${labels.slice(0, -1).join(", ")}, and ${labels[labels.length - 1]}`;
  }

  function changedFieldsSummary(fields: EditableTaskField[]): string {
    if (fields.length === 0) return "fields changed";
    if (fields.length <= 4) return `${listFieldLabels(fields)} changed`;
    const visibleFields = fields.slice(0, 3);
    const hiddenCount = fields.length - visibleFields.length;
    return `${fields.length} fields changed (${listFieldLabels(visibleFields)}, plus ${hiddenCount} more)`;
  }

  function updatedFieldsSummary(fields: EditableTaskField[]): string {
    if (fields.length === 0) return "fields";
    if (fields.length <= 4) return listFieldLabels(fields);
    const visibleFields = fields.slice(0, 3);
    const hiddenCount = fields.length - visibleFields.length;
    return `${fields.length} fields (${listFieldLabels(visibleFields)}, plus ${hiddenCount} more)`;
  }

  function taskChangeSummary(fields: EditableTaskFields, statusChanged: boolean): string {
    const beforeFields = editableFieldsFromTask(initialTask);
    const changedFields = (Object.keys(fields) as EditableTaskField[]).filter(
      (field) => fieldChanged(beforeFields[field], fields[field]) && !(statusChanged && field === "status")
    );
    if (statusChanged) {
      const base = `Changed status for "${fields.title}" from ${statusLabel(initialTask.status)} to ${statusLabel(fields.status)}`;
      return changedFields.length ? `${base}; also updated ${updatedFieldsSummary(changedFields)}` : base;
    }
    return `Updated task "${fields.title}": ${changedFieldsSummary(changedFields)}`;
  }

  async function save(closeAfter = true): Promise<boolean> {
    if (saving) return false;
    const fields = editableFieldsFromDraft();
    if (!validateDraft(fields)) return false;
    // "Nothing changed, nothing to save" holds only for a task that already
    // exists. A new task opened prefilled (from a meeting, trip, award, or
    // training requirement) matches its own starting values, and Create task
    // must still create it rather than close as if it had.
    if (!isNewTask && !hasUnsavedChanges) {
      if (closeAfter) close();
      return true;
    }

    const statusChanged = fields.status !== initialTask.status;
    const boardColumnChanged = fields.boardColumnId !== app.taskBoardColumnId(initialTask);
    const updated: Task = {
      ...initialTask,
      ...fields
    };
    if (isNewTask || boardColumnChanged) {
      updated.boardOrder = orderForAppend(
        app.tasks
          .filter((t) => app.taskBoardColumnId(t) === updated.boardColumnId && !t.isArchived && t.id !== initialTask.id)
          .map((t) => t.boardOrder)
      );
    }
    if (updated.status === "waiting" && (isNewTask || initialTask.status !== "waiting")) updated.waitingSince = nowTimestamp();
    if (updated.status === "complete" && (isNewTask || initialTask.status !== "complete")) updated.completedDate = app.today;
    if (updated.status !== "complete") updated.completedDate = undefined;
    saving = true;
    try {
      if (isNewTask) {
        await app.saveNewTask(updated);
      } else {
        await app.updateTask(
          updated,
          taskChangeSummary(fields, statusChanged),
          statusChanged ? "status_changed" : "updated"
        );
      }
      if (statusChanged && updated.status === "complete" && updated.employeeId && !updated.performanceInputCreated) {
        ui.performancePromptTask = updated;
      }
      if (closeAfter) close();
      return true;
    } catch (e) {
      error = `Save failed: ${e instanceof Error ? e.message : String(e)}`;
      return false;
    } finally {
      saving = false;
    }
  }

  async function autosaveAndClose() {
    if (saving) return;
    if (!hasUnsavedChanges) {
      close();
      return;
    }
    await save(true);
  }

  function discardAndClose() {
    close();
  }

  async function markDone() {
    if (isNewTask) return;
    const updated = await app.markTaskDone(initialTask);
    if (updated.employeeId && !updated.performanceInputCreated) {
      ui.performancePromptTask = updated;
    }
    close();
  }

  async function archive() {
    if (isNewTask) return;
    await app.updateTask({ ...initialTask, isArchived: true }, `Archived "${initialTask.title}"`, "archived");
    close();
  }

  async function deleteTask() {
    if (isNewTask || deleting) return;
    const unsavedNote = hasUnsavedChanges ? "\n\nUnsaved changes in this dialog will be discarded." : "";
    const confirmed = window.confirm(
      `Permanently delete "${initialTask.title}"?\n\nThis removes the task, its notes, and its checklist items.${unsavedNote}`
    );
    if (!confirmed) return;
    deleting = true;
    try {
      await app.deleteTask(initialTask);
      close();
    } catch (e) {
      error = `Delete failed: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      deleting = false;
    }
  }

  async function addNote() {
    if (isRichTextEmpty(newNote)) return;
    const body = newNote;
    const now = nowTimestamp();
    await app.putRecord(
      "taskNotes",
      { id: newId(), taskId: initialTask.id, body, noteType: "general", createdAt: now, updatedAt: now },
      { actionType: "updated", summary: `Added note to "${initialTask.title}"`, entityType: "tasks" }
    );
    newNote = emptyRichText();
  }

  async function addChecklistItem() {
    const title = newChecklistItem.trim();
    if (!title) return;
    await app.putRecord("checklistItems", {
      id: newId(),
      taskId: initialTask.id,
      title,
      isComplete: false,
      order: checklist.length + 1
    });
    newChecklistItem = "";
  }

  async function toggleChecklist(id: string) {
    const item = checklist.find((c) => c.id === id);
    if (!item) return;
    await app.putRecord("checklistItems", {
      ...item,
      isComplete: !item.isComplete,
      completedAt: !item.isComplete ? nowTimestamp() : undefined
    });
  }
</script>

<FormPage wide title={isNewTask ? "New Task" : "Task"} onclose={() => void autosaveAndClose()}>
  <div class="editor">
    <form
      onsubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <section class="writing">
        <label for="td-title">Title <span class="req">*</span></label>
        <input id="td-title" type="text" bind:value={draft.title} maxlength="200" placeholder="What needs to happen?" />
        {#if error}<div class="field-error" role="alert">{error}</div>{/if}

        <label for="td-desc">Description</label>
        <RichTextEditor id="td-desc" bind:value={draft.description} rows={4} maxlength={10000} ariaLabel="Task description" />
        <label class="show-on-card">
          <input
            type="checkbox"
            checked={draft.showOnCard === "description"}
            onchange={(e) => (draft.showOnCard = (e.currentTarget as HTMLInputElement).checked ? "description" : undefined)}
          />
          Show description on card
        </label>
      </section>

      <section class="properties">
        <h2><Icon name="board" /> Task details</h2>
        <div class="fields">
          <div>
            <label for="td-status">Status</label>
            <!-- Complete stays selectable as a plain label. Done (which also archives)
                 is the button below; picking the status here only labels the task. -->
            <select id="td-status" bind:value={draft.status} style="width:100%">
              {#each TASK_STATUSES as s (s.value)}<option value={s.value}>{s.label}</option>{/each}
            </select>
          </div>
          <div>
            <label for="td-column">Board column</label>
            <select id="td-column" bind:value={draft.boardColumnId} style="width:100%">
              {#each app.boardColumnOptions(draft.boardColumnId) as c (c.id)}<option value={c.id}>{c.label}</option>{/each}
            </select>
          </div>
          <div>
            <label for="td-priority">Priority</label>
            <select id="td-priority" bind:value={draft.priority} style="width:100%">
              {#each TASK_PRIORITIES as p (p.value)}<option value={p.value}>{p.label}</option>{/each}
            </select>
          </div>
          <div>
            <label for="td-emp">Employee</label>
            <select id="td-emp" bind:value={draft.employeeId} style="width:100%">
              <option value={undefined}>(none)</option>
              {#each app.activeEmployees as e (e.id)}<option value={e.id}>{e.displayName}</option>{/each}
            </select>
          </div>
          <div class="whole">
            <label for="td-proj">Project</label>
            <select id="td-proj" bind:value={draft.projectId} style="width:100%">
              <option value={undefined}>(none)</option>
              {#each app.activeProjects as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
            </select>
          </div>
        </div>
        <h2><Icon name="calendar" /> Schedule</h2>
        <div class="fields">
          <div>
            <label for="td-start">Start date</label>
            <input id="td-start" type="date" bind:value={draft.startDate} style="width:100%" />
          </div>
          <div>
            <label for="td-due">Due date</label>
            <input id="td-due" type="date" bind:value={draft.dueDate} style="width:100%" />
          </div>
          <div class="whole">
            <label for="td-reminder">Reminder date</label>
            <input id="td-reminder" type="date" bind:value={draft.reminderDate} style="width:100%" />
          </div>
        </div>
        <div class="tags">
          <label for="td-tags">Tags <span class="field-hint">(comma separated)</span></label>
          <input id="td-tags" type="text" bind:value={tagsText} style="width:100%" />
        </div>
      </section>

      <div class="actions">
        <button type="submit" class="primary" disabled={saving}>{saving ? "Saving..." : isNewTask ? "Create task" : "Save"}</button>
        {#if !isNewTask && !initialTask.isArchived}
          <button type="button" class="finish" title="Mark done and move to Archive" onclick={() => void markDone()}><Icon name="done" size={16} /> Done</button>
        {/if}
        {#if !isNewTask && !initialTask.isArchived}
          <button type="button" class="icon-btn" aria-label="Archive task" title="Archive" onclick={() => void archive()}><Icon name="archive" size={17} /></button>
        {/if}
        {#if !isNewTask}
          <button type="button" class="icon-btn danger" disabled={saving || deleting} aria-label="Delete task" title={deleting ? "Deleting…" : "Delete"} onclick={() => void deleteTask()}><Icon name="trash" size={17} /></button>
        {/if}
        <span class="spacer"></span>
        <button type="button" onclick={discardAndClose} title="Close without saving changes">Cancel</button>
      </div>
    </form>

    {#if !isNewTask}
      <div class="sections">
        <section>
          <h2><Icon name="done" /> Checklist {#if checklist.length}<span class="muted small">({checklist.filter((c) => c.isComplete).length} of {checklist.length} complete)</span>{/if}</h2>
          <label class="show-on-card">
            <input
              type="checkbox"
              checked={draft.showOnCard === "checklist"}
              onchange={(e) => (draft.showOnCard = (e.currentTarget as HTMLInputElement).checked ? "checklist" : undefined)}
            />
            Show checklist on card
          </label>
          <ul class="checklist">
            {#each checklist as item (item.id)}
              <li>
                <label class="check-label">
                  <input type="checkbox" checked={item.isComplete} onchange={() => void toggleChecklist(item.id)} />
                  <span class:done={item.isComplete}>{item.title}</span>
                </label>
              </li>
            {/each}
          </ul>
          <div style="display:flex; gap:.4rem;">
            <input
              type="text"
              placeholder="Add checklist item"
              aria-label="Add checklist item"
              bind:value={newChecklistItem}
              maxlength="200"
              style="flex:1"
              onkeydown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void addChecklistItem();
                }
              }}
            />
            <button type="button" onclick={() => void addChecklistItem()}>Add</button>
          </div>
        </section>

        <section>
          <h2><Icon name="notes" /> Notes</h2>
          <div class="note-entry">
            <RichTextEditor id="td-new-note" bind:value={newNote} rows={3} maxlength={10000} placeholder="Add a note" ariaLabel="New task note" />
            <button type="button" onclick={() => void addNote()}>Add</button>
          </div>
          {#each notes as note (note.id)}
            <div class="note">
              <div class="small muted">{formatTimestamp(note.createdAt)}</div>
              <RichTextView value={note.body} compact />
            </div>
          {/each}
        </section>
        {#if activity.length}
          <section>
            <h2><Icon name="activity" /> Recent activity</h2>
            <ul class="activity">
              {#each activity as entry (entry.id)}
                <li><span class="muted small">{formatTimestamp(entry.timestamp)}</span> — {entry.summary}</li>
              {/each}
            </ul>
          </section>
        {/if}
      </div>
    {/if}
  </div>
</FormPage>

<style>
  .editor {
    display: grid; align-items: start;
    grid-template-columns: minmax(0, 1fr) clamp(22rem, 30vw, 28rem);
    grid-template-rows: max-content max-content 1fr;
    gap: 1rem 1.3rem;
  }
  form { display: contents; }
  section {
    min-width: 0; padding: 1.2rem 1.35rem;
    background: var(--surface); border: 1px solid var(--border);
    border-radius: var(--radius-lg); box-shadow: var(--shadow);
  }
  .writing { background: linear-gradient(140deg, var(--accent-soft), transparent 46%), var(--surface); }
  .writing label:first-child { margin-top: 0; }
  #td-title { width: 100%; font-weight: 600; font-size: 1.28rem; letter-spacing: -.02em; }
  h2, .actions, .finish { display: flex; align-items: center; gap: .55rem; }
  h2 { font-size: 1.03rem; font-weight: 650; margin-bottom: .8rem; }
  h2 :global(svg) { color: var(--accent); }
  .properties { grid-column: 2; grid-row: 1 / 4; }
  .properties h2:not(:first-child), .tags {
    margin-top: 1.2rem; border-top: 1px solid var(--border); padding-top: 1.15rem;
  }
  .tags label { margin-top: 0; }
  .fields { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: .8rem; }
  .fields label { margin-top: 0; }
  .fields > div, .note-entry > :global(*), .sections input { min-width: 0; }
  .whole { grid-column: 1 / -1; }
  .actions { flex-wrap: wrap; }
  .actions .spacer { flex: 1; }
  .sections {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .note-entry {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: end;
    gap: .4rem;
    margin-bottom: .5rem;
  }
  @media (max-width: 1090px) {
    .editor { grid-template-columns: minmax(0,1fr); grid-template-rows: auto; }
    .properties { grid-column: auto; grid-row: auto; }
    section { padding: 1rem; }
  }
  @media (max-width: 420px) {
    .fields { grid-template-columns: minmax(0,1fr); }
  }
  .show-on-card {
    display: flex;
    align-items: center;
    gap: .4rem;
    font-weight: 400;
    font-size: .82rem;
    color: var(--text-muted);
    margin: .3rem 0 .4rem;
  }
  .checklist { list-style: none; padding: 0; margin: 0 0 .5rem; }
  .check-label { display: flex; gap: .45rem; align-items: baseline; font-weight: 400; margin: .15rem 0; }
  .check-label .done { text-decoration: line-through; color: var(--text-muted); }
  .note { border-top: 1px solid var(--border); padding: .4rem 0; }
  .activity { list-style: none; padding: 0; margin: 0; font-size: .85rem; }
  .activity li { padding: .35rem 0; overflow-wrap: anywhere; }
  .check-label span { overflow-wrap: anywhere; }
</style>
