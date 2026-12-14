<script lang="ts">
  import { tick } from "svelte";
  import { app } from "../../stores/app.svelte";
  import { ui } from "../../stores/ui.svelte";
  import { router } from "../../app/router.svelte";
  import { plannerWeek, scheduleContext, type AgendaItem } from "../../domain/rules/planner";
  import { addDays, formatDate, formatDateRange, formatLongDate } from "../../utils/dates";
  import Icon from "../common/Icon.svelte";

  let { draggingId, selectedId, oncancel, onclose, ondropcard, oncreate }: {
    draggingId?: string;
    selectedId?: string;
    oncancel?: () => void;
    onclose?: () => void;
    ondropcard?: () => void;
    oncreate?: (date: string) => void;
  } = $props();

  let start = $derived(ui.plannerStart || app.today);
  let week = $derived(plannerWeek(app, start));
  let target = $derived(app.tasks.find(t => t.id === (draggingId || selectedId)));
  let hoverDay = $state("");
  let dayList: HTMLDivElement | undefined = $state();
  // Empty picks the first day of a new week. Null means the user closed it.
  let expanded = $derived(ui.plannerDay === "" ? start : ui.plannerDay);

  function shift(delta: number) {
    ui.plannerStart = delta ? addDays(start, delta) : "";
    ui.plannerDay = "";
    dayList?.scrollTo(0, 0);
  }

  export async function focusDays() {
    await tick();
    dayList?.querySelector<HTMLButtonElement>(".day:not(:disabled)")?.focus();
  }

  function open(item: AgendaItem) {
    if (item.kind === "task") ui.openTaskDetail(item.id);
    else router.go(item.kind, item.id);
  }

  function setDate(date?: string) {
    if (!target) return;
    const task = target;
    if (date) ui.plannerDay = date;
    hoverDay = "";
    if (draggingId) ondropcard?.();
    else oncancel?.();
    void app.rescheduleTask(task, date);
  }

  function dragOver(e: DragEvent, date: string) {
    if (!draggingId || !target) return;
    e.preventDefault();
    hoverDay = date;
  }

  function drop(e: DragEvent, date: string) {
    if (!draggingId) return;
    e.preventDefault();
    setDate(date);
  }
</script>

<aside class="planner" aria-label="Week planner">
  <div class="planner-title">
    <span class="symbol"><Icon name="planner" size={19} /></span>
    <h2>Week planner</h2>
    <button type="button" class="icon-btn" aria-label="Open month calendar" title="Open month calendar"
      onclick={() => router.go("calendar", expanded && week.some(d => d.date === expanded) ? expanded : start)}><Icon name="calendar" size={17} /></button>
    {#if onclose}
      <button type="button" class="icon-btn" aria-label="Close planner" onclick={onclose}><Icon name="close" size={16} /></button>
    {/if}
  </div>
  <div class="range">
    <button type="button" class="icon-btn" aria-label="Previous seven days" onclick={() => shift(-7)}><Icon name="back" size={16} /></button>
    <span aria-live="polite">{formatDateRange(start, addDays(start, 6))}</span>
    <button type="button" class="icon-btn" aria-label="Next seven days" onclick={() => shift(7)}><Icon name="chevron" size={16} /></button>
    {#if start !== app.today}
      <button type="button" class="link" onclick={() => shift(0)}>Today</button>
    {/if}
  </div>
  {#if target}
    <div class="scheduling" role="status">
      <strong>{draggingId ? "Drop to set due date" : "Choose a due date"}</strong>
      <div class="picked" title={target.title}>{target.title}</div>
      {#if target.employeeId}<div>{app.employeeName(target.employeeId)}</div>{/if}
      {#if selectedId && !draggingId}
        <div class="schedule-actions">
          {#if target.dueDate}<button type="button" class="link" onclick={() => setDate()}>Clear due date</button>{/if}
          <button type="button" class="link" onclick={oncancel}>Cancel</button>
        </div>
      {/if}
    </div>
  {:else if onclose}
    <p class="hint">Drag a card to a day or select its date. All team events are shown.</p>
  {/if}
  <div class="days" bind:this={dayList}>
    {#each week as day (day.date)}
      {@const active = expanded === day.date && !target}
      {@const context = scheduleContext(day, target?.employeeId)}
      {@const tooEarly = target?.startDate && day.date < target.startDate}
      {@const extras = day.items.length - day.due}
      <div class="day-block" class:active class:dropping={draggingId && hoverDay === day.date && !tooEarly}
        role="group" aria-label={formatDate(day.date)}
        ondragover={(e) => dragOver(e, day.date)}
        ondragleave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hoverDay = ""; }}
        ondrop={(e) => drop(e, day.date)}>
        <button class="day" type="button" disabled={!!tooEarly} data-date={day.date}
          aria-expanded={target ? undefined : active}
          aria-label={target ? "Set due date to " + formatDate(day.date) + (context ? ", " + context : "") : undefined}
          onclick={() => target ? setDate(day.date) : (ui.plannerDay = active ? null : day.date)}>
          <span class="day-number" class:today={day.date === app.today}>{Number(day.date.slice(8))}</span>
          <span class="day-copy">
            <strong>{day.date === app.today ? "Today" : formatLongDate(day.date).split(",")[0]}</strong>
            {#if tooEarly}
              <small>Before start date</small>
            {:else}
              <small>{day.due ? day.due + (day.due === 1 ? " task" : " tasks") : "No tasks"}{extras ? " · " + extras + (extras === 1 ? " event" : " events") : ""}</small>
              {#if context}<small class="context">{context}</small>{/if}
            {/if}
          </span>
          {#if target && day.date === target.dueDate}
            <span class="current">Current</span>
          {:else if day.away && !target}
            <span class="away" title="People with leave or travel records"><Icon name="employees" size={14} />{day.away}<span class="sr-only"> with leave or travel records</span></span>
          {/if}
          <span class="caret"><Icon name={target ? "arrow" : "chevron"} size={14} /></span>
        </button>
        {#if active}
          <div class="agenda">
            {#each day.items as item}
              <button type="button" class="event" onclick={() => open(item)}>
                <span class="event-icon" data-kind={item.kind}><Icon name={item.kind === "task" ? "board" : item.kind} size={15} /></span>
                <span><strong>{item.title}</strong>
                  <small>{item.detail}{item.employeeId ? " · " + app.employeeName(item.employeeId) : ""}</small>
                </span>
              </button>
            {/each}
          </div>
          <button type="button" class="link add" onclick={() => oncreate ? oncreate(day.date) : ui.openNewTask({ dueDate: day.date })}>
            <Icon name="plus" size={15} /> Add task for {formatDateRange(day.date, undefined, { withYear: false })}
          </button>
        {/if}
      </div>
    {/each}
  </div>
</aside>

<style>
  .planner {
    display: flex; flex-direction: column; min-width: 0; min-height: 0;
    background: var(--surface); border-radius: var(--radius-lg); border: 1px solid var(--border);
    box-shadow: var(--shadow); overflow: hidden;
  }
  .planner-title, .range, .day, .event, .schedule-actions, .away, .add { display: flex; align-items: center; }
  .planner-title { gap: .4rem; padding: .8rem .85rem .55rem 1rem; }
  .planner-title h2 { margin: 0 auto 0 0; font-size: 1rem; }
  .symbol, .caret, .event-icon { display: grid; place-items: center; color: var(--accent); }
  .icon-btn { width: 1.7rem; min-height: 1.7rem; height: 1.7rem; }
  .range { margin: 0 .85rem .65rem; padding: .15rem .25rem; gap: .2rem; border-radius: var(--radius); background: var(--surface-2); }
  .range span { flex: 1; text-align: center; font-size: .82rem; font-weight: 600; }
  .range .link, .schedule-actions .link, .add { font-size: .78rem; }
  .hint, .scheduling { font-size: .78rem; margin: 0; padding: .15rem 1rem .85rem; color: var(--text-muted); }
  .scheduling { padding: .55rem 1rem; background: var(--accent-soft); color: var(--text); }
  .picked { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .schedule-actions { gap: .5rem; justify-content: space-between; margin-top: .2rem; }
  .days, .agenda { overflow-y: auto; }
  .agenda { max-height: 15rem; }
  .day-block { border-top: 1px solid var(--border); }
  .day-block.active { background: color-mix(in srgb, var(--accent-soft) 35%, transparent); }
  .day-block.dropping { background: var(--accent-soft); box-shadow: inset 0 0 0 2px var(--accent); }
  .day, .event { background: transparent; width: 100%; gap: .7rem; border: 0; box-shadow: none; text-align: left; padding: .68rem 1rem; }
  .day:focus-visible, .event:focus-visible { outline-offset: -3px; }
  .day:hover, .event:hover { background: var(--surface-2); }
  .day-number {
    display: grid; place-items: center; background: var(--surface-2); font-size: .96rem;
    font-weight: 650; width: 2.2rem; height: 2.2rem; flex: none; border-radius: 10px;
  }
  .day-number.today { background: var(--accent); color: var(--accent-text); }
  .day-copy { flex: 1; }
  strong { font-weight: 600; font-size: .85rem; }
  small { display: block; color: var(--text-muted); font-size: .76rem; font-weight: 400; }
  .away, .current { font-size: .73rem; gap: .22rem; color: var(--text-muted); }
  .context { color: var(--warning); font-weight: 600; }
  .caret { color: var(--text-muted); }
  .active .caret { transform: rotate(90deg); }
  .event { padding: .4rem 1rem; align-items: flex-start; overflow-wrap: anywhere; }
  .event strong { font-size: .8rem; }
  .event-icon { margin-top: .2rem; width: 2.2rem; flex: none; }
  .event-icon[data-kind="leave"], .event-icon[data-kind="travel"] { color: var(--warning); }
  .event-icon[data-kind="telework"], .event-icon[data-kind="meetings"] { color: var(--success); }
  .add { margin: .15rem .8rem .65rem; gap: .4rem; }
</style>
