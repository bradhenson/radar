<script lang="ts">
  import { app } from "../stores/app.svelte";
  import { ui } from "../stores/ui.svelte";
  import { router } from "./router.svelte";
  import { NAV } from "./navigation";
  import RichTextMigrationDialog from "../components/common/RichTextMigrationDialog.svelte";
  import Toasts from "../components/common/Toasts.svelte";
  import TaskDetail from "../components/forms/TaskDetail.svelte";
  import QuickAddTask from "../components/forms/QuickAddTask.svelte";
  import QuickNoteForm from "../components/forms/QuickNoteForm.svelte";
  import PerformanceInputForm from "../components/forms/PerformanceInputForm.svelte";
  import ConfirmDialog from "../components/common/ConfirmDialog.svelte";
  import Dialog from "../components/common/Dialog.svelte";
  import Icon from "../components/common/Icon.svelte";
  import WindowControls from "../components/common/WindowControls.svelte";
  import TodayPage from "../pages/TodayPage.svelte";
  import BoardPage from "../pages/BoardPage.svelte";
  import CalendarPage from "../pages/CalendarPage.svelte";
  import EmployeesPage from "../pages/EmployeesPage.svelte";
  import EmployeeDetailPage from "../pages/EmployeeDetailPage.svelte";
  import ProjectsPage from "../pages/ProjectsPage.svelte";
  import PerformancePage from "../pages/PerformancePage.svelte";
  import MeetingsPage from "../pages/MeetingsPage.svelte";
  import NotesPage from "../pages/NotesPage.svelte";
  import TrainingPage from "../pages/TrainingPage.svelte";
  import LeavePage from "../pages/LeavePage.svelte";
  import TeleworkPage from "../pages/TeleworkPage.svelte";
  import TravelPage from "../pages/TravelPage.svelte";
  import AwardsPage from "../pages/AwardsPage.svelte";
  import ActivityPage from "../pages/ActivityPage.svelte";
  import ReportsPage from "../pages/ReportsPage.svelte";
  import ArchivePage from "../pages/ArchivePage.svelte";
  import SettingsPage from "../pages/SettingsPage.svelte";
  import CommandPalette from "../components/common/CommandPalette.svelte";
  import { daysSinceTimestamp, formatDate, formatLongDate, formatTimestamp } from "../utils/dates";
  import { backupFilename, downloadJson } from "../utils/download";
  import { performanceInputPrefillFromTask } from "../domain/rules/performanceImport";
  import { navBadges, type NavBadge } from "../domain/rules/navBadges";
  import { DEFAULT_SETTINGS } from "../domain/models";
  import { isWailsHost, toggleMaximiseDesktopWindow } from "../data/wailsBridge";

  const desktopHost = isWailsHost();

  $effect(() => {
    void app.initialize();
  });

  // Theme handling: light / dark / system via data-theme attribute,
  // accent palette via data-palette, visual style via data-look, spacing via data-density.
  $effect(() => {
    const apply = () => {
      const pref = app.settings.theme;
      const dark =
        pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      document.documentElement.dataset.palette = app.settings.colorTheme ?? "default";
      document.documentElement.dataset.look = app.settings.look ?? DEFAULT_SETTINGS.look;
      document.documentElement.dataset.density = app.settings.density ?? DEFAULT_SETTINGS.density;
    };
    apply();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  });

  // Count badges beside the destinations that have something waiting, so it
  // shows from whichever page is open. The number always comes with words
  // (tooltip and screen-reader description), never color alone.
  let badges = $derived(
    navBadges({
      today: app.today,
      attention: app.attention,
      leaveRecords: app.leaveRecords,
      travelRecords: app.travelRecords,
      // Same roster the Training page reads, so the two counts cannot disagree.
      trainingOverdue: app.trainingStatusList.filter((r) => r.status.state === "overdue" || r.status.state === "expired").length
    })
  );
  function badgeFor(page: string): NavBadge | undefined {
    return (badges as Record<string, NavBadge | undefined>)[page];
  }

  let isDark = $derived(
    app.settings.theme === "dark" ||
      (app.settings.theme === "system" &&
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches)
  );

  // Narrow windows get a compact primary nav plus a "More" menu instead of a
  // long horizontal scroll strip.
  const PRIMARY_NAV = new Set(["board", "calendar", "today", "employees"]);
  let primaryNavItems = $derived(NAV.filter((i) => PRIMARY_NAV.has(i.page)));
  let moreNavItems = $derived(NAV.filter((i) => !PRIMARY_NAV.has(i.page)));
  let collapsed = $state(false);
  let isNarrow = $state(false);
  let moreOpen = $state(false);
  let moreWrap: HTMLDivElement | undefined = $state();
  let moreIsActive = $derived(moreNavItems.some((i) => i.page === router.current.page));
  // The narrow layout folds most destinations into More, so their counts roll up onto it.
  let moreBadgeCount = $derived(moreNavItems.reduce((sum, i) => sum + (badgeFor(i.page)?.count ?? 0), 0));
  let moreBadgeAlert = $derived(moreNavItems.some((i) => badgeFor(i.page)?.tone === "alert"));

  $effect(() => {
    const mq = window.matchMedia("(max-width: 700px)");
    const apply = () => {
      isNarrow = mq.matches;
      if (!mq.matches) moreOpen = false;
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  });

  function closeMoreOnOutsideClick(e: MouseEvent) {
    if (moreOpen && moreWrap && !moreWrap.contains(e.target as Node)) moreOpen = false;
  }

  // Move focus to the new page's heading on route changes so screen-reader and
  // keyboard users land at the top of the content, not wherever focus was.
  let lastFocusedPage: string | undefined;
  $effect(() => {
    const page = router.current.page;
    if (lastFocusedPage !== undefined && lastFocusedPage !== page) {
      requestAnimationFrame(() => {
        // A deep link may already have focused a specific card or opened a dialog.
        if (document.activeElement?.closest("main [data-card-id], [role=dialog]")) return;
        const heading = document.querySelector<HTMLElement>("main h1");
        if (heading) {
          window.scrollTo(0, 0);
          heading.setAttribute("tabindex", "-1");
          heading.focus({ preventScroll: true });
        }
      });
    }
    lastFocusedPage = page;
  });

  function toggleTheme() {
    void app.saveSettings({ ...app.settings, theme: isDark ? "light" : "dark" });
  }

  function handleTitlebarDoubleClick() {
    if (desktopHost) toggleMaximiseDesktopWindow();
  }

  async function exportBackup() {
    try {
      const pkg = await app.buildBackup();
      const saved = await downloadJson(backupFilename("RADAR_Backup", "json"), pkg);
      if (!saved) {
        // Cancelled native save dialog: the backup reminder must not reset.
        app.toast("Backup export cancelled", "info");
        return;
      }
      await app.markBackupCompleted(pkg);
      app.toast("Backup exported", "success");
    } catch (e) {
      app.toast(`Backup failed: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  }

  let detailTask = $derived(ui.detailTaskId ? app.tasks.find((t) => t.id === ui.detailTaskId) : undefined);

  // Full-page editors render in place of the routed page, so navigating while
  // one is open must dismiss it — otherwise the destination page would stay
  // hidden behind the form.
  let lastRoute = router.current.page + "/" + (router.current.param ?? "");
  $effect(() => {
    const route = router.current.page + "/" + (router.current.param ?? "");
    if (route === lastRoute) return;
    lastRoute = route;
    if (ui.detailTaskId) ui.detailTaskId = undefined;
    if (ui.newTaskOpen) ui.closeNewTask();
    if (ui.performanceFormPrefill || ui.performanceFormInput) ui.closePerformanceForm();
  });

  // Current record for the post-input "archive this task?" prompt; resolved by
  // id so the archive acts on the latest task state, never a stale snapshot.
  let archivePromptTask = $derived(
    ui.archivePromptTaskId ? app.tasks.find((t) => t.id === ui.archivePromptTaskId && !t.isArchived) : undefined
  );

  async function archivePromptedTask() {
    const task = archivePromptTask;
    ui.archivePromptTaskId = undefined;
    if (!task) return;
    await app.updateTask({ ...task, isArchived: true }, `Archived "${task.title}"`, "archived");
    app.toast(`Archived "${task.title}"`, "success", async () => {
      const current = app.tasks.find((t) => t.id === task.id);
      if (current) await app.updateTask({ ...current, isArchived: false }, `Restored "${task.title}"`, "restored");
    });
  }

  function globalKeydown(e: KeyboardEvent) {
    if (e.key === "Escape" && moreOpen) {
      moreOpen = false;
      moreWrap?.querySelector("button")?.focus();
      return;
    }
    // Ctrl+K works everywhere, including while typing, independent of the
    // single-key shortcut setting (it is modifier-based).
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
      e.preventDefault();
      ui.searchOpen = !ui.searchOpen;
      return;
    }
    if (!app.settings.enableSingleKeyShortcuts) return;
    const target = e.target as HTMLElement;
    const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable;
    if (typing || e.ctrlKey || e.altKey || e.metaKey) return;
    if (ui.newTaskOpen || ui.quickAddOpen || ui.quickNoteOpen || ui.searchOpen || ui.detailTaskId || ui.performanceFormPrefill || ui.performanceFormInput || ui.performancePromptTask || ui.archivePromptTaskId)
      return;
    switch (e.key.toLowerCase()) {
      case "n":
        e.preventDefault();
        ui.openNewTask();
        break;
      case "q":
        e.preventDefault();
        ui.quickAddOpen = true;
        break;
      case "j":
        e.preventDefault();
        ui.quickNoteOpen = true;
        break;
      case "p":
        e.preventDefault();
        ui.performanceFormPrefill = {};
        break;
      case "t":
        router.go("today");
        break;
      case "b":
        router.go("board");
        break;
      case "e":
        router.go("employees");
        break;
      case "m":
        router.go("meetings");
        break;
    }
  }

  let backupAgeText = $derived(
    app.meta.lastBackupAt ? `Last backup ${formatTimestamp(app.meta.lastBackupAt)}` : app.hasOperatorData ? "No backup yet" : "No local records"
  );

  // Local save state (IndexedDB write) and "backed up" (exported file the user
  // confirmed) are different guarantees, tracked by separate chips.
  let backupAgeDays = $derived(
    app.meta.lastBackupAt ? daysSinceTimestamp(app.meta.lastBackupAt, app.today) : undefined
  );
  let backupStale = $derived(
    (!app.meta.lastBackupAt && app.meta.changesSinceBackup > 0) ||
      (backupAgeDays !== undefined && backupAgeDays >= app.settings.backupReminderDays) ||
      app.meta.changesSinceBackup >= app.settings.backupChangeThreshold
  );
  let backupChipText = $derived(
    !app.meta.lastBackupAt
      ? "No backup yet"
      : backupAgeDays === 0
        ? "Backed up today"
        : `Backup ${backupAgeDays}d ago`
  );
</script>

{#snippet navCount(badge: NavBadge | undefined)}
  <!-- The count is for the eye; its words live in the link's description. -->
  {#if badge}
    <span class="nav-count" class:alert={badge.tone === "alert"} aria-hidden="true">{badge.count > 99 ? "99+" : badge.count}</span>
  {/if}
{/snippet}

<svelte:window onkeydown={globalKeydown} onclick={closeMoreOnOutsideClick} />

{#if desktopHost && !app.initialized}
  <div class="startup-titlebar">
    <strong>RADAR</strong><span class="spacer"></span><WindowControls />
  </div>
{/if}

{#if app.storageFault === "blocked"}
  <div class="page fault-screen">
    <h1>RADAR can't open its database</h1>
    <p>
      Another RADAR window or tab is holding an older version of the database open, so this window cannot
      upgrade it.
    </p>
    <p><strong>Close every other RADAR window and tab</strong>, then retry.</p>
    <button type="button" class="primary" onclick={() => location.reload()}>Retry</button>
  </div>
{:else if app.storageFault === "locked"}
  <div class="page fault-screen">
    <h1>RADAR is already open in another window</h1>
    <p>
      To prevent two windows from overwriting each other's changes, only one RADAR window can save at a time.
      The other window is currently the editing window.
    </p>
    <p>Close the other RADAR windows and retry, or make this the editing window (the other window will stop saving within a few seconds).</p>
    <div style="display:flex; gap:.5rem; flex-wrap:wrap">
      <button type="button" class="primary" onclick={() => location.reload()}>Retry</button>
      <button type="button" onclick={() => void app.initialize({ takeOverWriterLease: true })}>Use this window for editing</button>
    </div>
  </div>
{:else if app.storageFault === "versionchange"}
  <div class="page fault-screen">
    <h1>The database changed in another window</h1>
    <p>
      Another RADAR window upgraded or replaced the database. This window has stopped saving to protect your
      data. Reload to continue working here.
    </p>
    <button type="button" class="primary" onclick={() => location.reload()}>Reload</button>
  </div>
{:else if app.storageFault === "lease_lost"}
  <div class="page fault-screen">
    <h1>Another window took over editing</h1>
    <p>
      You chose to edit in a different RADAR window, so this one has stopped saving. Close this window, or
      reload it to take editing back.
    </p>
    <button type="button" class="primary" onclick={() => location.reload()}>Reload and edit here</button>
  </div>
{:else if app.initError}
  <div class="page">
    <h1>RADAR could not start</h1>
    <p class="field-error">{app.initError}</p>
    <p>Local storage may be blocked in this browser. Reload to try again, or run the environment test page.</p>
    <button type="button" onclick={() => location.reload()}>Reload</button>
  </div>
{:else if !app.initialized}
  <div class="page"><p class="muted">Initializing data…</p></div>
{:else}
  <div class="shell" class:desktop-shell={desktopHost} class:collapsed={collapsed && !isNarrow}>
    <header class="topbar" class:desktop-titlebar={desktopHost}>
      <!-- The maximize button remains the keyboard-accessible alternative to this native title-bar gesture. -->
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="titlebar-brand-region" ondblclick={handleTitlebarDoubleClick}>
        <span class="brand" title={app.settings.applicationName}>
          <svg class="brand-icon" viewBox="0 0 36 36" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <path d="M32.5 13A15.4 15.4 0 1 1 23 3.5" />
            <path d="M27 15a9.5 9.5 0 1 1-6-6" opacity=".7" />
            <path d="M18 18 30 6A17 17 0 0 1 35 18Z" fill="currentColor" opacity=".24" stroke="none" />
            <path d="M18 18 30 6" stroke-width="2.7" />
            <circle cx="18" cy="18" r="3" fill="currentColor" stroke="none" />
            <circle cx="8" cy="9" r="2.3" fill="white" stroke="none" />
          </svg>
          <span class="brand-wordmark">{app.settings.applicationName}</span>
        </span>
        {#if !isNarrow}
          <button type="button" class="icon-btn sidebar-toggle" aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onclick={() => (collapsed = !collapsed)}><Icon name="sidebar" size={18} /></button>
          <button type="button" class="current-date" title={formatLongDate(app.today)} onclick={() => router.go("today")}>
            {formatLongDate(app.today).slice(0, 3)}, {formatDate(app.today)}
          </button>
        {/if}
      </div>
      <button type="button" class="search-trigger" onclick={() => (ui.searchOpen = true)} title="Search everything (Ctrl+K)" aria-label="Search">
        <Icon name="search" size={17} />
        <span class="search-trigger-text">Search {app.settings.applicationName}…</span>
        <kbd>Ctrl K</kbd>
      </button>
      <div class="utility">
        {#if app.saveStatus !== "saved" || app.storageKind !== "memory"}
          <span class="save-status" data-status={app.saveStatus} title="Local save status. Export a backup to keep a separate copy.">
            <Icon name={app.saveStatus === "saved" ? "done" : app.saveStatus === "saving" ? "review" : "alert"} size={16} />
            {#if app.saveStatus === "saving"}Saving…{:else if app.saveStatus === "error"}Save failed{:else}Saved locally{/if}
          </span>
        {/if}
        <!-- The backup control lives in the sidebar footer; the narrow layout has no sidebar,
             so it stays in the topbar there. -->
        {#if isNarrow}
          <button
            type="button"
            class="chip backup-chip"
            class:stale={backupStale}
            title={`${backupAgeText} · ${app.meta.changesSinceBackup} change(s) since. Click to export a JSON backup.`}
            onclick={() => void exportBackup()}
            disabled={app.saveStatus === "saving"}
          >
            <Icon name="download" size={14} />
            {backupChipText}
          </button>
        {/if}
        {#if app.storageKind === "memory"}
          <span class="badge overdue" title="IndexedDB is unavailable. Data will be lost when this tab closes unless you export a backup.">
            Memory-only storage
          </span>
        {/if}
        <button type="button" class="icon-btn" onclick={() => (ui.quickAddOpen = true)} title="Quick add task (Q)" aria-label="Quick add task">
          <Icon name="plus" size={20} />
        </button>
        <button type="button" class="icon-btn" onclick={() => (ui.quickNoteOpen = true)} title="Jot a quick note (J)" aria-label="Quick note">
          <Icon name="notes" size={17} />
        </button>
        <button type="button" class="icon-btn" onclick={toggleTheme} title="Toggle light/dark theme" aria-label="Toggle theme">
          <Icon name={isDark ? "sun" : "moon"} size={17} />
        </button>
      </div>
      {#if desktopHost}<WindowControls />{/if}
    </header>
    <div class="body">
      {#if isNarrow}
        <nav class="compactnav" aria-label="Main navigation">
          {#each primaryNavItems as item (item.page)}
            {@const badge = badgeFor(item.page)}
            <a
              href={"#/" + item.page}
              class:active={router.current.page === item.page}
              aria-current={router.current.page === item.page ? "page" : undefined}
              aria-describedby={badge ? `nav-badge-${item.page}` : undefined}
              title={badge?.description}
            >
              <span class="nav-icon"><Icon name={item.icon} size={16} /></span>
              <span>{item.label}</span>
              {@render navCount(badge)}
            </a>
            {#if badge}<span class="sr-only" id={`nav-badge-${item.page}`}>{badge.description}</span>{/if}
          {/each}
          <div class="more-wrap" bind:this={moreWrap}>
            <button
              type="button"
              class="more-button"
              class:active={moreIsActive}
              aria-expanded={moreOpen}
              aria-haspopup="menu"
              onclick={() => (moreOpen = !moreOpen)}
            >
              More ▾
              {#if moreBadgeCount > 0}
                <span class="nav-count" class:alert={moreBadgeAlert} aria-hidden="true">{moreBadgeCount > 99 ? "99+" : moreBadgeCount}</span>
                <span class="sr-only">, {moreBadgeCount} item{moreBadgeCount === 1 ? "" : "s"} need attention</span>
              {/if}
            </button>
            {#if moreOpen}
              <div class="more-menu" role="menu" aria-label="More destinations">
                {#each moreNavItems as item (item.page)}
                  {@const badge = badgeFor(item.page)}
                  <a
                    role="menuitem"
                    href={"#/" + item.page}
                    class:active={router.current.page === item.page}
                    aria-current={router.current.page === item.page ? "page" : undefined}
                    aria-describedby={badge ? `nav-badge-${item.page}` : undefined}
                    title={badge?.description}
                    onclick={() => (moreOpen = false)}
                  >
                    <span class="nav-icon"><Icon name={item.icon} size={16} /></span>
                    <span>{item.label}</span>
                    {@render navCount(badge)}
                  </a>
                  {#if badge}<span class="sr-only" id={`nav-badge-${item.page}`}>{badge.description}</span>{/if}
                {/each}
              </div>
            {/if}
          </div>
        </nav>
      {:else}
        <nav class="sidenav" aria-label="Main navigation">
          <div class="destinations">
          {#each NAV as item (item.page)}
            {@const badge = badgeFor(item.page)}
            {#if item.section}<div class="section">{item.section}</div>{/if}
            <a
              href={"#/" + item.page}
              class:active={router.current.page === item.page}
              aria-current={router.current.page === item.page ? "page" : undefined}
              aria-describedby={badge ? `nav-badge-${item.page}` : undefined}
              title={badge ? item.label + " · " + badge.description : item.label}
              aria-label={item.label}
            >
              <span class="nav-icon"><Icon name={item.icon} size={18} /></span>
              <span class="nav-label">{item.label}</span>
              {@render navCount(badge)}
            </a>
            {#if badge}<span class="sr-only" id={`nav-badge-${item.page}`}>{badge.description}</span>{/if}
          {/each}
          </div>
          <div class="sidenav-footer">
            <button
              type="button"
              class="chip backup-chip"
              class:stale={backupStale}
              title={`${backupAgeText} · ${app.meta.changesSinceBackup} change(s) since. Click to export a JSON backup.`}
              onclick={() => void exportBackup()}
              disabled={app.saveStatus === "saving"}
            >
              <Icon name="download" size={18} />
              <span class="backup-text" aria-hidden="true">Export backup<small>{backupChipText}</small></span>
              <span class="sr-only">Export backup · {backupChipText}</span>
            </button>
          </div>
        </nav>
      {/if}

      <main>
        {#if !app.hasOperatorData}
          <section class="recovery-banner" role="status">
            <div>
              <strong>No RADAR records found in this {app.storageKind === "sqlite" ? "desktop database" : "browser"}.</strong>
              <span>
                If you expected existing data,
                {app.storageKind === "sqlite" ? "the wrong database file may be open" : "browser storage may have been cleared"}.
                Import your latest JSON backup before creating new records.
              </span>
            </div>
            <button type="button" class="primary" onclick={() => router.go("settings")}>Restore backup</button>
          </section>
        {/if}
        {#if ui.newTaskOpen}
          <TaskDetail defaults={ui.newTaskDefaults} onclose={() => ui.closeNewTask()} />
        {:else if detailTask}
          {#key detailTask.id}
            <TaskDetail task={detailTask} />
          {/key}
        {:else if ui.performanceFormPrefill || ui.performanceFormInput}
          <PerformanceInputForm
            input={ui.performanceFormInput}
            prefill={ui.performanceFormPrefill ?? {}}
            onclose={() => ui.closePerformanceForm()}
          />
        {:else if router.current.page === "today"}
          <TodayPage />
        {:else if router.current.page === "board"}
          <BoardPage />
        {:else if router.current.page === "calendar"}
          <CalendarPage />
        {:else if router.current.page === "employees" && router.current.param}
          <EmployeeDetailPage employeeId={router.current.param} />
        {:else if router.current.page === "employees"}
          <EmployeesPage />
        {:else if router.current.page === "projects"}
          <ProjectsPage />
        {:else if router.current.page === "meetings"}
          <MeetingsPage />
        {:else if router.current.page === "notes"}
          <NotesPage />
        {:else if router.current.page === "performance"}
          <PerformancePage />
        {:else if router.current.page === "training"}
          <TrainingPage />
        {:else if router.current.page === "leave"}
          <LeavePage />
        {:else if router.current.page === "telework"}
          <TeleworkPage />
        {:else if router.current.page === "travel"}
          <TravelPage />
        {:else if router.current.page === "awards"}
          <AwardsPage />
        {:else if router.current.page === "reports"}
          <ReportsPage />
        {:else if router.current.page === "activity"}
          <ActivityPage />
        {:else if router.current.page === "archive"}
          <ArchivePage />
        {:else if router.current.page === "settings"}
          <SettingsPage />
        {:else}
          <TodayPage />
        {/if}
      </main>
    </div>

  </div>

  {#if ui.quickAddOpen}
    <QuickAddTask onclose={() => (ui.quickAddOpen = false)} />
  {/if}
  {#if ui.quickNoteOpen}
    <QuickNoteForm onclose={() => (ui.quickNoteOpen = false)} />
  {/if}
  {#if ui.searchOpen}
    <CommandPalette onclose={() => (ui.searchOpen = false)} />
  {/if}
  {#if ui.performancePromptTask}
    {@const t = ui.performancePromptTask}
    <Dialog title="Create performance input?" onclose={() => (ui.performancePromptTask = undefined)}>
      <p>
        Create a performance input for <strong>{app.employeeName(t.employeeId)}</strong> from the completed work
        “{t.title}”?
      </p>
      <div style="display:flex; gap:.5rem; justify-content:flex-end;">
        <button type="button" onclick={() => (ui.performancePromptTask = undefined)}>Not now</button>
        <button
          type="button"
          class="primary"
          onclick={() => {
            ui.performanceFormPrefill = performanceInputPrefillFromTask(t, {
              today: app.today,
              notes: app.taskNotes,
              checklistItems: app.checklistItems
            });
            ui.performancePromptTask = undefined;
          }}>Create input</button
        >
      </div>
    </Dialog>
  {/if}
  {#if archivePromptTask}
    <ConfirmDialog
      title="Archive task?"
      message={`The performance input is saved. Archive "${archivePromptTask.title}" to move it off the board? You can restore it from the Archive page.`}
      confirmLabel="Archive task"
      onconfirm={() => void archivePromptedTask()}
      oncancel={() => (ui.archivePromptTaskId = undefined)}
    />
  {/if}
  <RichTextMigrationDialog />
  <Toasts />
{/if}

<style>
  .shell {
    display: flex;
    flex-direction: column;
    --rail: 14rem;
    --nav-bg: #0d2531;
    --mint: #8bf1d5;
    min-height: 100vh;
    background: var(--bg);
  }
  .desktop-shell { --topbar-h: 2.75rem; }
  .desktop-shell .topbar { padding-top: .2rem; padding-bottom: .2rem; }
  .desktop-titlebar { --wails-draggable: no-drag; }
  .startup-titlebar {
    --wails-draggable: drag;
    user-select: none;
  }
  .desktop-titlebar button { --wails-draggable: no-drag; }
  .collapsed { --rail: 4.4rem; }
  .titlebar-brand-region, .utility { display: flex; align-items: center; flex: 1; min-width: 0; gap: .4rem; }
  .utility { justify-content: flex-end; }
  .desktop-titlebar .titlebar-brand-region {
    --wails-draggable: drag;
    display: flex;
    align-items: center;
    align-self: stretch;
    flex: 1;
    min-width: 0;
    user-select: none;
  }
  .startup-titlebar {
    display: flex;
    align-items: center;
    height: 2.75rem;
    padding: .2rem 1rem;
    border-bottom: 1px solid var(--border);
    background: var(--surface);
  }
  .topbar {
    display: flex;
    align-items: center;
    gap: .7rem;
    min-height: var(--topbar-h);
    padding: .5rem 1.1rem;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    position: sticky;
    top: 0;
    z-index: 50;
    box-shadow: none;
  }
  .brand {
    display: flex; align-items: center; gap: .7rem; width: var(--rail); flex: none;
    padding: 0 .9rem 0 1.24rem; margin-left: -1.1rem;
  }
  .brand-wordmark { font-size: 1.16rem; font-weight: 740; letter-spacing: .13em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .brand-icon { width: 2.15rem; height: 2.15rem; flex: none; color: var(--mint); }
  @media (min-width: 701px) {
    .brand { min-height: var(--topbar-h); margin-block: -.7rem; background: var(--nav-bg); color: #fff; padding-inline: 1.15rem; }
    .desktop-shell .brand { margin-block: -.25rem; }
    .collapsed .brand { justify-content: center; }
    .topbar::after { content: ""; position: absolute; left: 0; bottom: -1px; width: var(--rail); height: 2px; background: var(--nav-bg); }
  }
  .sidebar-toggle { margin-left: .6rem; }
  .current-date {
    color: var(--text-muted); background: none; border: 0; padding: 0 .35rem;
    box-shadow: none; font-size: .82rem; white-space: nowrap;
  }
  .current-date:hover { color: var(--text); }
  .spacer { flex: 1; }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: .4rem;
    min-height: 1.85rem;
    padding: .2rem .7rem;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface);
    color: var(--text-muted);
    font-size: .78rem;
    font-weight: 600;
    white-space: nowrap;
  }
  .save-status {
    display: flex; align-items: center; gap: .4rem; font-size: .78rem; white-space: nowrap; color: var(--text-muted);
    margin-right: .25rem; padding-right: 1rem; border-right: 1px solid var(--border-strong);
  }
  .save-status[data-status="saved"] :global(svg) { color: var(--success); }
  .save-status[data-status="error"] { color: var(--danger); }

  .backup-chip {
    cursor: pointer;
    font-weight: 600;
    min-height: 1.85rem;
  }
  .backup-chip:hover { color: var(--text); }
  .backup-chip.stale {
    color: var(--warning);
    border-color: color-mix(in srgb, var(--warning) 60%, var(--border));
  }

  .icon-btn {
    display: inline-grid;
    place-items: center;
    width: 2.1rem;
    height: 2.1rem;
    padding: 0;
    border-radius: 999px;
    color: var(--text-muted);
  }
  .icon-btn:hover { color: var(--text); }

  .search-trigger {
    display: inline-flex;
    align-items: center;
    gap: .45rem;
    width: clamp(16rem, 28vw, 29rem);
    min-height: 2.15rem;
    padding: .2rem .45rem .2rem .6rem;
    border: 1px solid var(--border);
    border-radius: 20px;
    background: color-mix(in srgb, var(--bg) 82%, transparent);
    box-shadow: none;
    color: var(--text-muted);
    font-size: .8rem;
    font-weight: 500;
    text-align: left;
  }
  .search-trigger:hover {
    color: var(--text);
    border-color: color-mix(in srgb, var(--accent) 32%, var(--border));
  }
  .search-trigger-text { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .search-trigger kbd {
    flex: 0 0 auto;
    padding: .08rem .35rem;
    border: 1px solid var(--border);
    border-radius: 5px;
    background: var(--surface-2);
    color: var(--text-muted);
    font-size: .66rem;
    font-family: inherit;
    white-space: nowrap;
  }

  @media (max-width: 1260px) { .desktop-shell .current-date, .desktop-shell .save-status[data-status="saved"] { display: none; } }
  @media (max-width: 1060px) {
    .current-date, .save-status[data-status="saved"] { display: none; }
    .search-trigger { width: 14rem; }
  }
  /* Narrow topbars fall back to the icon-only affordance. */
  @media (max-width: 900px) {
    .search-trigger { min-width: 0; padding: .2rem; justify-content: center; width: 2.1rem; height: 2.1rem; }
    .search-trigger-text, .search-trigger kbd { display: none; }
  }

  .fault-screen {
    max-width: 38rem;
    margin: 3rem auto;
  }

  .body { display: flex; flex: 1; min-height: 0; }

  .sidenav {
    width: var(--rail);
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    padding: 0;
    --surface-2: #203e4b;
    --text: #f5fbff;
    --text-muted: #a6bfca;
    --border: #ffffff20;
    --border-strong: #ffffff30;
    --overdue-bg: #583944;
    --overdue-fg: #ffb8b5;
    --warning: #ffce87;
    --accent: var(--mint);
    background: linear-gradient(var(--nav-bg), #102c38 70%, var(--nav-bg));
    position: sticky;
    top: var(--topbar-h);
    align-self: flex-start;
    height: calc(100vh - var(--topbar-h));
    overflow: hidden;
  }
  .destinations { overflow-y: auto; flex: 1; padding: 1.35rem .8rem .7rem; }
  .sidenav a {
    display: flex;
    align-items: center;
    position: relative;
    gap: .8rem; min-height: 2.35rem; padding: .35rem .75rem; border-radius: 10px;
    color: color-mix(in srgb, var(--text-muted) 80%, var(--text)); text-decoration: none;
    margin-bottom: .12rem; font-weight: 500;
    transition: background-color .12s ease, color .12s ease;
  }
  .sidenav a:hover { background: color-mix(in srgb, var(--surface-2) 80%, transparent); color: var(--text); text-decoration: none; }
  .sidenav a.active {
    background: var(--mint);
    color: var(--nav-bg);
    font-weight: 650;
  }
  .nav-icon {
    display: inline-grid;
    place-items: center;
    width: 1.35rem;
    flex: 0 0 auto;
    opacity: .85;
  }
  .sidenav a.active .nav-icon { opacity: 1; }
  .sidenav a:focus-visible, .sidenav button:focus-visible { outline-color: var(--mint); }
  .sidenav .nav-count { border: none; }
  /* Count badge: a neutral pill for an open decision, the overdue colors for
     something already late. Pushed to the row's right edge in the sidebar. */
  .nav-count {
    margin-left: auto;
    min-width: 1.3rem;
    padding: .05rem .4rem;
    border-radius: 999px;
    border: 1px solid var(--border-strong);
    background: var(--surface-2);
    color: var(--text);
    font-size: .68rem;
    font-weight: 700;
    line-height: 1.35;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .nav-count.alert {
    border-color: transparent;
    background: var(--overdue-bg);
    color: var(--overdue-fg);
  }
  .compactnav .nav-count { margin-left: .35rem; }
  .sidenav .section {
    font-size: .66rem;
    text-transform: uppercase;
    letter-spacing: .18em;
    color: var(--text-muted);
    margin: 1.25rem .75rem .45rem;
    font-weight: 750;
    opacity: .9;
  }
  .sidenav .section:first-child { margin-top: 0; }
  .sidenav-footer { padding: .7rem .85rem; border-top: 1px solid var(--border); }
  .sidenav-footer .backup-chip {
    width: 100%; justify-content: flex-start; gap: .7rem; background: #ffffff08;
    border: 1px solid var(--border); border-radius: 11px; padding: .55rem .75rem; box-shadow: none;
    color: var(--text); text-align: left; font-size: .83rem;
  }
  .backup-text small { display: block; color: var(--text-muted); font-size: .73rem; font-weight: 450; }
  .stale .backup-text small, .backup-chip.stale :global(svg) { color: var(--warning); }
  .sidenav-footer .backup-chip:hover { background: var(--surface-2); }
  .collapsed .nav-label, .collapsed .brand-wordmark, .collapsed .backup-text { display: none; }
  .collapsed .sidenav .section { font-size: 0; border-top: 1px solid var(--border); margin: .5rem; }
  .collapsed .sidenav .section:first-child { display: none; }
  .collapsed .destinations { padding: 1rem .55rem; }
  .collapsed .sidenav a, .collapsed .sidenav-footer .backup-chip { justify-content: center; min-height: 2.4rem; padding: 0; }
  .collapsed .nav-count { position: absolute; top: 0; right: -.1rem; font-size: .6rem; padding: 0 .18rem; min-width: 1rem; }
  @media (max-height: 948px) {
    .sidenav a { min-height: 1.95rem; padding-block: .28rem; margin-bottom: 0; }
    .sidenav .section { margin-block: .8rem .25rem; }
    .destinations { padding-top: .85rem; }
    .sidenav-footer { padding-block: .45rem; }
  }
  main { flex: 1; min-width: 0; overflow-x: auto; }
  /* Headings receive programmatic focus on route changes; a focus ring there
     is noise (the location change itself is the signal). */
  main :global(h1[tabindex="-1"]:focus) { outline: none; }

  /* Compact navigation for narrow windows: four primary destinations plus a
     More menu, instead of one horizontally scrolling 14-item strip. */
  .compactnav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: .25rem;
    width: 100%;
    padding: .4rem .55rem;
    border-bottom: 1px solid var(--border);
    background: color-mix(in srgb, var(--surface) 55%, var(--bg));
  }
  .compactnav a,
  .compactnav .more-button {
    display: inline-flex;
    align-items: center;
    gap: .35rem;
    min-height: 2.1rem;
    padding: .3rem .55rem;
    border: none;
    border-radius: 9px;
    background: none;
    box-shadow: none;
    color: var(--text-muted);
    text-decoration: none;
    font-weight: 600;
    font-size: .85rem;
    white-space: nowrap;
  }
  .compactnav a:hover,
  .compactnav .more-button:hover {
    background: color-mix(in srgb, var(--surface-2) 80%, transparent);
    color: var(--text);
    text-decoration: none;
  }
  .compactnav a.active,
  .compactnav .more-button.active {
    background: var(--accent-soft);
    color: var(--accent);
  }
  .more-wrap {
    position: relative;
    margin-left: auto;
  }
  .more-menu {
    position: absolute;
    right: 0;
    top: calc(100% + .3rem);
    min-width: 17rem;
    padding: .3rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    background: var(--surface-elevated);
    box-shadow: var(--shadow-lg);
    z-index: 60;
    display: flex;
    flex-direction: column;
  }
  .more-menu a {
    display: flex;
    width: 100%;
  }

  .recovery-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin: 1rem 1.6rem 0;
    padding: .8rem 1rem;
    border: 1px solid color-mix(in srgb, var(--warning) 35%, var(--border));
    border-radius: var(--radius);
    background: var(--duesoon-bg);
    color: var(--duesoon-fg);
    box-shadow: var(--shadow-xs);
  }
  .recovery-banner div {
    display: grid;
    gap: .15rem;
  }
  .recovery-banner span {
    font-size: .84rem;
  }

  @media (max-width: 900px) {
    .shell:not(.collapsed) { --rail: 11rem; }
    .destinations { padding-inline: .45rem; }
    .sidenav a { gap: .45rem; padding-inline: .5rem; }
    .titlebar-brand-region { flex: auto; }
    .utility { flex: none; gap: .1rem; flex-wrap: wrap; max-width: 100%; }
  }
  @media (max-width: 700px) {
    .topbar { flex-wrap: wrap; gap: .25rem; padding-inline: .6rem; }
    .brand { width: auto; max-width: 100%; padding: 0; margin: 0; gap: .4rem; }
    .brand-wordmark { font-size: .9rem; }
    .brand-icon { width: 1.6rem; height: 1.6rem; color: var(--accent); }
    .backup-chip { font-size: .7rem; padding-inline: .5rem; }
    .body { flex-direction: column; }
    .recovery-banner {
      align-items: flex-start;
      flex-direction: column;
      margin: .75rem .9rem 0;
    }
  }
  @media (max-width: 480px) {
    .compactnav .nav-icon, .brand-wordmark { display: none; }
    .compactnav { gap: .05rem; padding-inline: .25rem; }
    .compactnav a, .compactnav .more-button { padding-inline: .45rem; font-size: .8rem; }
  }
</style>
