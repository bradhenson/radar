<script lang="ts">
  import type { Snippet } from "svelte";
  import Coast from "./Coast.svelte";

  // Keep the title, quick filters, and actions in one compact, wrapping row.
  let { title, titleMinWidth, section = "Workspace", sectionHref, panoramic = false, meta, filters, actions }: {
    panoramic?: boolean;
    title: string;
    /** Reserve space when the title changes between views. */
    titleMinWidth?: string;
    section?: string;
    /** Optional link back to a parent page (e.g. "#/employees"). */
    sectionHref?: string;
    /** Extra content beside the title (badges, role, team). */
    meta?: Snippet;
    filters?: Snippet;
    actions?: Snippet;
  } = $props();
</script>

<header class="workspace-header" class:detail-header={Boolean(sectionHref)} class:panoramic>
  {#if panoramic}<Coast />{/if}
  <div class="workspace-heading">
    {#if sectionHref}
      <a class="workspace-back" href={sectionHref}><span aria-hidden="true">‹</span> {section}</a>
    {/if}
    <h1 style:min-width={titleMinWidth}>{title}</h1>
    {#if meta}<div class="workspace-meta">{@render meta()}</div>{/if}
  </div>
  {#if filters}<div class="workspace-filters">{@render filters()}</div>{/if}
  {#if actions}<div class="workspace-actions">{@render actions()}</div>{/if}
</header>

<style>
  .workspace-header {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: .55rem 1rem;
    margin-bottom: .8rem;
    flex-shrink: 0;
  }
  :global(:root[data-density="compact"]) .workspace-header { margin-bottom: .5rem; }
  .workspace-heading { display: flex; align-items: center; flex-wrap: wrap; gap: .4rem .7rem; min-width: 0; }
  .workspace-back { color: var(--text-muted); font-size: .8rem; white-space: nowrap; }
  .workspace-back:hover { color: var(--accent); text-decoration: none; }
  h1 { font-size: 1.95rem; letter-spacing: -.032em; margin: 0; font-weight: 650; }
  .workspace-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: .35rem .6rem;
    color: var(--text-muted);
    font-size: .85rem;
  }
  .workspace-filters { display: flex; align-items: center; min-width: 0; }
  .workspace-actions { grid-column: 3; display: flex; align-items: center; flex-wrap: wrap; justify-content: flex-end; gap: .5rem; }
  .panoramic {
    position: relative; isolation: isolate; color: white;
    min-height: clamp(7rem, 13vh, 9.5rem);
    padding: 1rem 1.55rem; border-radius: 17px; overflow: hidden;
    background: #102e3d; margin-bottom: 1.15rem;
  }
  .panoramic .workspace-heading, .panoramic .workspace-actions { position: relative; }
  .panoramic .workspace-heading { align-items: flex-start; flex-direction: column; }
  .panoramic h1 { font-size: 2.35rem; font-weight: 650; line-height: 1.1; }
  .panoramic .workspace-meta { color: #d1e8ee; }
  .panoramic :global(.view-toggle) {
    padding: 0; gap: .4rem; border: none; background: transparent;
  }
  .panoramic :global(.view-toggle button) {
    color: #e2eff4; background: #0c243a61; border-radius: 2rem; padding-inline: .8rem;
  }
  .panoramic :global(.view-toggle button:hover) { background: #ffffff30; }
  .panoramic :global(.view-toggle button.active) {
    color: #122c36; background: white; border-color: white; box-shadow: none;
  }
  .panoramic .workspace-actions :global(button:not(.primary)) {
    color: white; background: #0d293b9c; border-color: #ffffff46;
  }
  .panoramic .workspace-actions :global(button:not(.primary):hover),
  .panoramic .workspace-actions :global(button[aria-pressed="true"]) {
    background: #214957; border-color: #94f5db; color: #94f5db;
  }
  .panoramic .workspace-actions :global(button.primary) {
    background: #8bf1d5; color: #0b3336; border-color: transparent; font-weight: 650;
  }
  .panoramic .workspace-actions :global(button.primary:hover) { background: #afffe8; }
  .panoramic :global(button:focus-visible) { outline-color: white; }
  @media (min-width: 941px) {
    :global(:root[data-density="compact"]) .panoramic {
      min-height: 4.5rem; padding-block: .6rem;
    }
    :global(:root[data-density="compact"]) .panoramic .workspace-heading { flex-direction: row; align-items: center; }
    :global(:root[data-density="compact"]) .panoramic h1 { font-size: 1.65rem; }
  }
  @media (max-height: 790px) and (min-width: 941px) {
    .panoramic { min-height: 5.5rem; padding-block: .55rem; }
    .panoramic h1 { font-size: 1.85rem; }
  }
  @media (max-width: 1060px) {
    .panoramic { padding-inline: 1rem; }
    .panoramic :global(.view-toggle button:not(.active)) { background: #0c243ac9; }
    .panoramic :global(.view-toggle button) { padding-inline: .45rem; }
    .panoramic .workspace-actions :global(button:not(.primary):not([aria-pressed="true"])) { background: #0c243acc; }
    .panoramic h1, .panoramic .workspace-meta { text-shadow: 0 1px 5px #102e3d; }
  }
  @media (min-width: 1201px) {
    .detail-header { grid-template-columns: minmax(0, 1fr) auto; }
    .detail-header .workspace-filters { grid-column: 1 / -1; grid-row: 2; }
    .detail-header .workspace-actions { grid-column: 2; grid-row: 1; }
  }
  @media (max-width: 1200px) {
    .workspace-header { grid-template-columns: minmax(0, 1fr) auto; }
    .workspace-filters { grid-column: 1 / -1; grid-row: 2; }
    .workspace-actions { grid-column: 2; grid-row: 1; }
  }
  @media (max-width: 760px) {
    .workspace-header { margin-bottom: .7rem; }
    .panoramic { padding: .9rem; }
    .panoramic h1 { font-size: 1.75rem; }
    h1 { font-size: 1.35rem; }
    .workspace-actions { grid-column: 1 / -1; grid-row: 2; justify-content: flex-start; }
    .workspace-filters { grid-row: 3; }
  }
  @media print {
    .panoramic { color: inherit; background: none; min-height: auto; padding: 0; }
    .panoramic .workspace-meta { color: inherit; text-shadow: none; }
    .panoramic .workspace-actions, .panoramic :global(.view-toggle) { display: none; }
  }
</style>
