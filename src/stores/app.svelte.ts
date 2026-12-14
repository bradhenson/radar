// Central application state and service layer (plan section 8.7).
// All mutations pass through here: they persist via the DataStore,
// update reactive state, and record activity entries.

import type {
  ActivityEntry,
  AppSettings,
  IsoDate,
  AttentionSnooze,
  AwardRecord,
  BoardColumnDefinition,
  ChecklistItem,
  Competency,
  Employee,
  EmployeeInteraction,
  EmployeeNote,
  EmployeeTrainingRecord,
  EvaluationCycle,
  LeaveRecord,
  MeetingNote,
  PerformanceElement,
  PerformanceInput,
  Project,
  QuickNote,
  RecurringTask,
  SavedBoardView,
  Task,
  TaskNote,
  TeleworkRecord,
  TravelRecord,
  TrainingRequirement
} from "../domain/models";
import { DEFAULT_BOARD_COLUMN_SEEDS, DEFAULT_SETTINGS, normalizeAppSettings, normalizeTaskStatus, statusLabel } from "../domain/models";
import type { CollectionName, CollectionTypes, DataStore, DatabaseSnapshot, MutationOp, StoreMeta } from "../data/DataStore";
import { COLLECTION_NAMES, deleteOp, putOp } from "../data/DataStore";
import { IndexedDbDataStore, StorageBlockedError, StorageLockedError, type ConnectionLossReason } from "../data/IndexedDbDataStore";
import { InMemoryDataStore } from "../data/InMemoryDataStore";
import { WailsDataStore } from "../data/WailsDataStore";
import {
  onDesktopDatabaseChanged,
  wailsAppBindings,
  wailsAutoBackupBindings,
  wailsStoreBindings,
  type AutoBackupInfo
} from "../data/wailsBridge";
import {
  AUTO_BACKUP_INTERVAL_MINUTES,
  autoBackupDue,
  autoBackupFilename,
  changesAfterBackup,
  clampAutoBackupKeepDays
} from "../domain/rules/autoBackup";
import { createBackupPackage, snapshotFromBackup, type BackupPackage } from "../data/backup";
import { createSampleSnapshot } from "../data/seed";
import {
  describeMigrationReport,
  emptyMigrationReport,
  migrateRecordRichText,
  migrationReportIsEmpty,
  planRichTextMigration,
  RICH_TEXT_MIGRATION_FIELDS,
  type RichTextMigrationReport
} from "../data/richTextMigration";
import { newId } from "../utils/ids";
import { formatDate, isValidIsoDate, nowTimestamp, todayIso } from "../utils/dates";
import { orderForAppend } from "../domain/rules/boardOrder";
import { planRecurringTasks, recurrenceInstanceKey } from "../domain/rules/recurrence";
import { withColumnEntry } from "../domain/rules/columnAge";
import { applyBulkTaskChange, bulkChangeAction, bulkChangePhrase, type BulkTaskChange } from "../domain/rules/bulkTasks";
import { priorityLabel } from "../domain/models";
import { richTextFromPlainText } from "../utils/richTextDoc";
import { statusChangeForLaneMove } from "../domain/rules/laneStatus";
import { computeAttention, snoozeKey, type AttentionItem } from "../domain/rules/attention";
import { expiredActivityEntryIds } from "../domain/rules/activityRetention";
import { activeEmployeesByDisplayName } from "../domain/rules/employees";
import { requirementAppliesTo, rollingExpiration, trainingStatus, type TrainingStatus } from "../domain/rules/training";

export type SaveStatus = "saved" | "saving" | "error";

export interface TrainingStatusRow {
  requirement: TrainingRequirement;
  employee: Employee;
  record?: EmployeeTrainingRecord;
  status: TrainingStatus;
}

export interface Toast {
  id: string;
  message: string;
  kind: "info" | "success" | "error";
  undo?: () => void;
}

export interface StoragePersistenceStatus {
  supported: boolean;
  persistAvailable: boolean;
  estimateAvailable: boolean;
  persisted?: boolean;
  usageBytes?: number;
  quotaBytes?: number;
  error?: string;
}

const MUTATING_ACTIVITY = new Set(["created", "updated", "status_changed", "completed", "reopened", "archived", "restored", "deleted"]);

export class AppStore {
  // --- reactive entity state ------------------------------------------------
  competencies = $state<Competency[]>([]);
  employees = $state<Employee[]>([]);
  projects = $state<Project[]>([]);
  tasks = $state<Task[]>([]);
  boardColumns = $state<BoardColumnDefinition[]>([]);
  taskNotes = $state<TaskNote[]>([]);
  checklistItems = $state<ChecklistItem[]>([]);
  recurringTasks = $state<RecurringTask[]>([]);
  performanceElements = $state<PerformanceElement[]>([]);
  evaluationCycles = $state<EvaluationCycle[]>([]);
  performanceInputs = $state<PerformanceInput[]>([]);
  trainingRequirements = $state<TrainingRequirement[]>([]);
  employeeTrainingRecords = $state<EmployeeTrainingRecord[]>([]);
  leaveRecords = $state<LeaveRecord[]>([]);
  teleworkRecords = $state<TeleworkRecord[]>([]);
  travelRecords = $state<TravelRecord[]>([]);
  awardRecords = $state<AwardRecord[]>([]);
  employeeInteractions = $state<EmployeeInteraction[]>([]);
  employeeNotes = $state<EmployeeNote[]>([]);
  quickNotes = $state<QuickNote[]>([]);
  meetingNotes = $state<MeetingNote[]>([]);
  activityEntries = $state<ActivityEntry[]>([]);
  attentionSnoozes = $state<AttentionSnooze[]>([]);

  settings = $state<AppSettings>({ ...DEFAULT_SETTINGS });
  meta = $state<StoreMeta>({ databaseId: "", changesSinceBackup: 0 });
  saveStatus = $state<SaveStatus>("saved");
  storageKind = $state<"indexeddb" | "memory" | "sqlite" | "unknown">("unknown");
  storagePersistence = $state<StoragePersistenceStatus>({
    supported: false,
    persistAvailable: false,
    estimateAvailable: false
  });
  /** Where automatic backups go and what is there; undefined outside the desktop app. */
  autoBackupInfo = $state<AutoBackupInfo | undefined>(undefined);
  /** Why the most recent automatic backup failed, cleared by the next success. */
  autoBackupError = $state<string | undefined>(undefined);
  /** Database file details when running in the desktop (Wails) shell. */
  desktopInfo = $state<{ path: string; sizeBytes: number } | undefined>(undefined);
  /**
    * Blocking storage fault. "blocked": another window holds an older database
   * version open. "locked": another window holds the writer lease. The
   * connection-loss reasons arrive mid-session via onConnectionLost.
   */
  storageFault = $state<"blocked" | "locked" | ConnectionLossReason | undefined>(undefined);
  initialized = $state(false);
  initError = $state<string | undefined>(undefined);
  /**
   * Set when this database still holds pre-Tiptap note text. The conversion is
   * deliberately not automatic: it is preceded by a backup the user must accept,
   * so a one-way change to real notes never happens without their say-so.
   */
  pendingRichTextMigration = $state<RichTextMigrationReport | undefined>(undefined);
  /** What the conversion actually did, once it has run. */
  richTextMigrationResult = $state<RichTextMigrationReport | undefined>(undefined);
  today = $state(todayIso());
  toasts = $state<Toast[]>([]);

  private store: DataStore = new InMemoryDataStore();
  private sessionId = newId();

  // --- derived --------------------------------------------------------------
  attention = $derived<AttentionItem[]>(
    computeAttention({
      today: this.today,
      settings: this.settings,
      tasks: this.tasks,
      employees: this.employees,
      performanceInputs: this.performanceInputs,
      interactions: this.employeeInteractions,
      trainingRecords: this.employeeTrainingRecords,
      trainingRequirements: this.trainingRequirements,
      leaveRecords: this.leaveRecords,
      teleworkRecords: this.teleworkRecords,
      travelRecords: this.travelRecords,
      awardRecords: this.awardRecords,
      lastBackupAt: this.meta.lastBackupAt,
      changesSinceBackup: this.meta.changesSinceBackup,
      snoozes: this.attentionSnoozes
    })
  );

  activeEmployees = $derived(activeEmployeesByDisplayName(this.employees));
  hasOperatorData = $derived(
    this.competencies.length > 0 ||
    this.employees.length > 0 ||
    this.projects.length > 0 ||
    this.tasks.length > 0 ||
    this.taskNotes.length > 0 ||
    this.checklistItems.length > 0 ||
    this.recurringTasks.length > 0 ||
    this.performanceElements.length > 0 ||
    this.evaluationCycles.length > 0 ||
    this.performanceInputs.length > 0 ||
    this.trainingRequirements.length > 0 ||
    this.employeeTrainingRecords.length > 0 ||
    this.leaveRecords.length > 0 ||
    this.teleworkRecords.length > 0 ||
    this.travelRecords.length > 0 ||
    this.awardRecords.length > 0 ||
    this.employeeInteractions.length > 0 ||
    this.employeeNotes.length > 0 ||
    this.quickNotes.length > 0 ||
    this.meetingNotes.length > 0
  );
  competencyList = $derived(
    [...this.competencies].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }) || a.id.localeCompare(b.id))
  );
  activeCompetencies = $derived(this.competencyList.filter((c) => c.active));

  // One derived roster row per (active requirement × applicable employee);
  // every training view reads status from here so they cannot disagree.
  trainingStatusList = $derived.by<TrainingStatusRow[]>(() => {
    const recByKey = new Map(this.employeeTrainingRecords.map((r) => [`${r.employeeId}|${r.trainingRequirementId}`, r]));
    const rows: TrainingStatusRow[] = [];
    for (const requirement of this.trainingRequirements) {
      if (!requirement.active) continue;
      for (const employee of this.activeEmployees) {
        if (!requirementAppliesTo(requirement, employee)) continue;
        const record = recByKey.get(`${employee.id}|${requirement.id}`);
        rows.push({
          requirement,
          employee,
          record,
          status: trainingStatus(requirement, record, this.today, this.settings.trainingWarningDays)
        });
      }
    }
    return rows;
  });
  activeProjects = $derived(this.projects.filter((p) => p.status === "active" && !p.isArchived));
  boardColumnList = $derived(
    [...this.boardColumns].sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label))
  );
  activeBoardColumns = $derived(this.boardColumnList);

  employeeName(id: string | undefined): string {
    if (!id) return "";
    return this.employees.find((e) => e.id === id)?.displayName ?? "(unknown)";
  }

  projectName(id: string | undefined): string {
    if (!id) return "";
    const p = this.projects.find((p) => p.id === id);
    return p?.shortName || p?.name || "(unknown)";
  }

  competencyCode(id: string | undefined): string {
    if (!id) return "";
    return this.competencies.find((c) => c.id === id)?.code ?? "";
  }

  competencyOptions(currentCompetencyId?: string): Competency[] {
    const options = this.competencyList.filter((c) => c.active || c.id === currentCompetencyId);
    if (currentCompetencyId && !options.some((c) => c.id === currentCompetencyId)) {
      options.push({
        id: currentCompetencyId,
        code: "(missing)",
        name: "Missing competency",
        active: false,
        createdAt: "",
        updatedAt: ""
      });
    }
    return options;
  }

  competencyEmployeeCount(id: string): number {
    return this.employees.filter((e) => e.competencyId === id && !e.isArchived).length;
  }

  competencyProjectCount(id: string): number {
    return this.projects.filter((p) => p.competencyId === id && !p.isArchived).length;
  }

  competencyTaskCount(id: string): number {
    return this.tasks.filter((t) => t.competencyId === id && !t.isArchived).length;
  }

  boardColumnLabel(id: string | undefined): string {
    if (!id) return "";
    return this.boardColumns.find((c) => c.id === id)?.label ?? this.legacyBoardColumnLabel(id);
  }

  boardColumnOptions(currentColumnId?: string): BoardColumnDefinition[] {
    const options = [...this.activeBoardColumns];
    if (currentColumnId && !options.some((c) => c.id === currentColumnId)) {
      options.push({
        id: currentColumnId,
        label: this.boardColumnLabel(currentColumnId),
        sortOrder: Number.MAX_SAFE_INTEGER,
        createdAt: "",
        updatedAt: ""
      });
    }
    return options;
  }

  taskBoardColumnId(task: Task): string {
    return task.boardColumnId || this.defaultBoardColumnIdForStatus(task.status);
  }

  boardColumnTaskCount(id: string): number {
    return this.tasks.filter((t) => !t.isArchived && t.status !== "cancelled" && this.taskBoardColumnId(t) === id).length;
  }

  defaultBoardColumnId(): string {
    return this.activeBoardColumns.find((c) => c.id === "inbox")?.id ?? this.activeBoardColumns[0]?.id ?? "inbox";
  }

  // --- lifecycle --------------------------------------------------------------
  /**
   * Open storage and load state. A blocked upgrade or a writer lease held by
   * another window is a BLOCKING fault (recovery screen), never a silent
   * fallback to memory — memory-only mode is reserved for environments where
   * IndexedDB is genuinely unavailable (plan 9.5 outcome C).
   */
  async initialize(options: { takeOverWriterLease?: boolean } = {}): Promise<void> {
    this.storageFault = undefined;
    this.initError = undefined;
    try {
      const desktopBindings = wailsStoreBindings();
      if (desktopBindings) {
        // Desktop shell (Wails): SQLite via the Go bridge. Deliberately no
        // fallback to IndexedDB here — that would silently split data into
        // the WebView2 profile. A failed bridge surfaces as initError.
        const desktop = new WailsDataStore(desktopBindings);
        await desktop.initialize();
        this.store = desktop;
        this.storageKind = "sqlite";
        // A second writer (the optional MCP server) commits directly to
        // radar.db. Re-read when it does, so this window neither hides those
        // records nor overwrites them from stale memory (working rule 18).
        onDesktopDatabaseChanged(() => void this.refreshFromDisk());
      } else if (IndexedDbDataStore.isSupported()) {
        try {
          const idb = new IndexedDbDataStore({
            forceWriterLease: options.takeOverWriterLease,
            onConnectionLost: (reason) => {
              this.storageFault = reason;
            }
          });
          await idb.initialize();
          this.store = idb;
          this.storageKind = "indexeddb";
        } catch (e) {
          if (e instanceof StorageBlockedError) {
            this.storageFault = "blocked";
            return;
          }
          if (e instanceof StorageLockedError) {
            this.storageFault = "locked";
            return;
          }
          console.warn("IndexedDB unavailable, falling back to in-memory store", e);
          this.store = new InMemoryDataStore();
          await this.store.initialize();
          this.storageKind = "memory";
        }
      } else {
        await this.store.initialize();
        this.storageKind = "memory";
      }
      await this.loadAll();
      this.detectRichTextMigration();
      await this.pruneActivityEntries();
      await this.generateRecurringTasks();
      await this.refreshStoragePersistence();
      await this.refreshDesktopInfo();
      await this.refreshAutoBackupInfo();
      this.initialized = true;
      // After the app is usable: building a backup must never delay startup.
      void this.runAutoBackup("startup");
    } catch (e) {
      this.initError = e instanceof Error ? e.message : String(e);
    }
    this.startClock();
  }

  /**
   * Re-read every collection after an external writer committed to the same
   * database file (desktop/dbwatch.go emits the signal). Records already
   * open in a form keep their draft state; only the persisted lists reload.
   */
  private refreshing = false;
  async refreshFromDisk(): Promise<void> {
    if (this.refreshing || !this.initialized) return;
    this.refreshing = true;
    try {
      await this.loadAll();
      this.toast("Reloaded — the database changed outside this window", "info");
    } catch (e) {
      this.toast(`Reload failed: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      this.refreshing = false;
    }
  }

  private clockStarted = false;
  /** Keep "today" current across midnight while the app stays open. */
  private startClock(): void {
    if (this.clockStarted) return;
    this.clockStarted = true;
    setInterval(() => {
      const next = todayIso();
      if (next === this.today) return;
      this.today = next;
      // A new day can bring recurring tasks into their create-ahead window.
      if (this.initialized && !this.storageFault) void this.generateRecurringTasks();
    }, 60_000);
    setInterval(() => {
      if (this.initialized && !this.storageFault) void this.runAutoBackup("interval");
    }, AUTO_BACKUP_INTERVAL_MINUTES * 60_000);
  }

  /** Boot from an already-initialized store (unit tests, alternate hosts). */
  async initializeFrom(store: DataStore): Promise<void> {
    this.store = store;
    this.storageKind = store.kind;
    await this.loadAll();
    this.initialized = true;
  }

  private async loadAll(): Promise<void> {
    const snapshot = await this.store.exportSnapshot();
    this.applySnapshotToState(snapshot);
    this.settings = this.migrateSettings(snapshot.settings ?? { ...DEFAULT_SETTINGS });
    this.meta = snapshot.meta;
    if (!snapshot.settings || JSON.stringify(snapshot.settings) !== JSON.stringify(this.settings)) {
      await this.store.saveSettings(this.plainRecord(this.settings));
    }
    await this.ensureBoardColumns();
    await this.migrateTaskStatuses();
    await this.removeRetiredTaskFields();
  }

  private migrateSettings(settings: unknown): AppSettings {
    return normalizeAppSettings(settings);
  }

  private async refreshStoragePersistence(): Promise<void> {
    const storage = typeof navigator !== "undefined" ? navigator.storage : undefined;
    if (!storage) {
      this.storagePersistence = {
        supported: false,
        persistAvailable: false,
        estimateAvailable: false
      };
      return;
    }

    try {
      const persistAvailable = typeof storage.persist === "function";
      const estimateAvailable = typeof storage.estimate === "function";
      const persisted =
        typeof storage.persisted === "function" ? await storage.persisted() : undefined;
      const estimate = estimateAvailable ? await storage.estimate() : {};
      this.storagePersistence = {
        supported: true,
        persistAvailable,
        estimateAvailable,
        persisted,
        usageBytes: estimate.usage,
        quotaBytes: estimate.quota
      };
    } catch (e) {
      this.storagePersistence = {
        supported: true,
        persistAvailable: typeof storage.persist === "function",
        estimateAvailable: typeof storage.estimate === "function",
        error: e instanceof Error ? e.message : String(e)
      };
    }
  }

  /** Refresh database file details from the desktop shell, if present. */
  private async refreshDesktopInfo(): Promise<void> {
    if (this.storageKind !== "sqlite") return;
    const bindings = wailsStoreBindings();
    if (!bindings) return;
    try {
      const info = JSON.parse(await bindings.GetDatabaseInfo()) as { path: string; sizeBytes: number };
      this.desktopInfo = { path: info.path, sizeBytes: info.sizeBytes };
    } catch {
      this.desktopInfo = undefined;
    }
  }

  // --- automatic backups (desktop app only) --------------------------------
  private autoBackupRunning = false;

  private async refreshAutoBackupInfo(): Promise<void> {
    const bindings = wailsAutoBackupBindings();
    if (!bindings) {
      this.autoBackupInfo = undefined;
      return;
    }
    try {
      this.autoBackupInfo = JSON.parse(await bindings.GetAutoBackupInfo()) as AutoBackupInfo;
    } catch {
      this.autoBackupInfo = undefined;
    }
  }

  /**
   * Save an automatic backup if one is due (rules in domain/rules/autoBackup.ts).
   * It is the same package a manual export writes, so Import backup restores
   * it. A success counts as a backup: it resets the change counter and the
   * reminder. Never throws; a failure is kept in `autoBackupError` and shown
   * once as a toast rather than every half hour. Returns whether a file was
   * written.
   */
  async runAutoBackup(trigger: "startup" | "interval" | "manual"): Promise<boolean> {
    const bindings = wailsAutoBackupBindings();
    if (!bindings || this.autoBackupRunning) return false;
    const due =
      trigger === "manual"
        ? this.hasOperatorData
        : autoBackupDue(
            {
              enabled: this.settings.autoBackupEnabled,
              hasData: this.hasOperatorData,
              changesSinceBackup: this.meta.changesSinceBackup,
              existingFiles: this.autoBackupInfo?.count
            },
            trigger
          );
    if (!due) return false;
    this.autoBackupRunning = true;
    try {
      const changesWhenBuilt = this.meta.changesSinceBackup;
      const pkg = await this.buildBackup();
      const info = JSON.parse(
        await bindings.WriteAutoBackup(
          autoBackupFilename(this.meta.databaseId, this.today),
          JSON.stringify(pkg),
          clampAutoBackupKeepDays(this.settings.autoBackupKeepDays)
        )
      ) as AutoBackupInfo;

      const nextMeta: StoreMeta = {
        ...($state.snapshot(this.meta) as StoreMeta),
        lastBackupAt: pkg.exportedAt,
        changesSinceBackup: changesAfterBackup(this.meta.changesSinceBackup, changesWhenBuilt)
      };
      const ops: MutationOp[] = [{ kind: "saveMeta", meta: nextMeta }];
      // One activity line per day's file, not one per half-hourly refresh of it.
      const entry = info.created
        ? this.buildActivityEntry(
            "system",
            "backup",
            "exported",
            `Saved automatic backup ${info.latestName} with ${Object.values(pkg.integrity.recordCounts).reduce((a, b) => a + b, 0)} records`
          )
        : undefined;
      if (entry) ops.push(putOp("activityEntries", entry));
      await this.store.mutate(ops);
      if (entry) this.activityEntries.push(entry);
      this.meta = nextMeta;
      this.autoBackupInfo = info;
      this.autoBackupError = undefined;
      if (trigger === "manual") this.toast(`Automatic backup saved: ${info.latestName}`, "success");
      return true;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (this.autoBackupError !== message || trigger === "manual") {
        this.toast(`Automatic backup failed: ${message}`, "error");
      }
      this.autoBackupError = message;
      return false;
    } finally {
      this.autoBackupRunning = false;
    }
  }

  async chooseAutoBackupFolder(): Promise<void> {
    const bindings = wailsAutoBackupBindings();
    if (!bindings) return;
    try {
      const raw = await bindings.ChooseAutoBackupFolder();
      if (raw === "") return;
      this.autoBackupInfo = JSON.parse(raw) as AutoBackupInfo;
      this.toast("Automatic backup folder changed", "success");
      // A newly chosen folder gets a backup straight away so it is never empty.
      await this.runAutoBackup("manual");
    } catch (e) {
      this.toast(`Could not change the backup folder: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  }

  async resetAutoBackupFolder(): Promise<void> {
    const bindings = wailsAutoBackupBindings();
    if (!bindings) return;
    try {
      this.autoBackupInfo = JSON.parse(await bindings.ResetAutoBackupFolder()) as AutoBackupInfo;
      this.toast("Automatic backups return to the default folder", "success");
      await this.runAutoBackup("manual");
    } catch (e) {
      this.toast(`Could not reset the backup folder: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  }

  async openAutoBackupFolder(): Promise<void> {
    const bindings = wailsAutoBackupBindings();
    if (!bindings) return;
    try {
      await bindings.OpenAutoBackupFolder();
    } catch (e) {
      this.toast(`Could not open the backup folder: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  }

  async requestPersistentStorage(): Promise<void> {
    const storage = typeof navigator !== "undefined" ? navigator.storage : undefined;
    if (!storage || typeof storage.persist !== "function") {
      await this.refreshStoragePersistence();
      this.toast("This browser does not expose persistent storage requests", "info");
      return;
    }

    try {
      const granted = await storage.persist();
      await this.refreshStoragePersistence();
      if (granted) {
        this.toast("Persistent browser storage granted", "success");
      } else {
        this.toast("Persistent browser storage was not granted by this browser", "info");
      }
    } catch (e) {
      await this.refreshStoragePersistence();
      this.toast(`Persistent storage request failed: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  }

  async openDesktopDatabaseFile(): Promise<void> {
    if (this.storageKind !== "sqlite") return;
    const bindings = wailsAppBindings();
    if (!bindings) return;
    try {
      const path = await bindings.OpenDatabaseFile();
      if (path === "") return;
      await this.loadAll();
      await this.refreshDesktopInfo();
      this.toast("Database opened", "success");
    } catch (e) {
      this.toast(`Could not open database: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  }

  async createDesktopDatabaseFile(): Promise<void> {
    if (this.storageKind !== "sqlite") return;
    const bindings = wailsAppBindings();
    if (!bindings) return;
    try {
      const path = await bindings.CreateDatabaseFile();
      if (path === "") return;
      await this.loadAll();
      await this.refreshDesktopInfo();
      this.toast("New database created", "success");
    } catch (e) {
      this.toast(`Could not create database: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  }

  async openDesktopDatabaseFolder(): Promise<void> {
    if (this.storageKind !== "sqlite") return;
    const bindings = wailsAppBindings();
    if (!bindings) return;
    try {
      await bindings.OpenDatabaseFolder();
    } catch (e) {
      this.toast(`Could not open database folder: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  }

  private applySnapshotToState(snapshot: DatabaseSnapshot): void {
    this.competencies = snapshot.collections.competencies;
    this.employees = snapshot.collections.employees;
    this.projects = snapshot.collections.projects;
    this.tasks = snapshot.collections.tasks;
    this.boardColumns = snapshot.collections.boardColumns;
    this.taskNotes = snapshot.collections.taskNotes;
    this.checklistItems = snapshot.collections.checklistItems;
    this.recurringTasks = snapshot.collections.recurringTasks;
    this.performanceElements = snapshot.collections.performanceElements;
    this.evaluationCycles = snapshot.collections.evaluationCycles;
    this.performanceInputs = snapshot.collections.performanceInputs;
    this.trainingRequirements = snapshot.collections.trainingRequirements;
    this.employeeTrainingRecords = snapshot.collections.employeeTrainingRecords;
    this.leaveRecords = snapshot.collections.leaveRecords;
    this.teleworkRecords = snapshot.collections.teleworkRecords;
    this.travelRecords = snapshot.collections.travelRecords;
    this.awardRecords = snapshot.collections.awardRecords;
    this.employeeInteractions = snapshot.collections.employeeInteractions;
    this.employeeNotes = snapshot.collections.employeeNotes;
    this.quickNotes = snapshot.collections.quickNotes;
    this.meetingNotes = snapshot.collections.meetingNotes;
    this.activityEntries = snapshot.collections.activityEntries;
    this.attentionSnoozes = snapshot.collections.attentionSnoozes;
  }

  private stateList<K extends CollectionName>(name: K): CollectionTypes[K][] {
    return this[name] as unknown as CollectionTypes[K][];
  }

  private plainRecord<T>(record: T): T {
    return $state.snapshot(record) as T;
  }

  private plainRecords<T>(records: T[]): T[] {
    return records.map((record) => this.plainRecord(record));
  }

  private legacyBoardColumnLabel(id: string): string {
    return (
      DEFAULT_BOARD_COLUMN_SEEDS.find((c) => c.id === id)?.label ??
      id
        .split(/[-_]/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ")
    );
  }

  private defaultBoardColumnIdForStatus(status: string): string {
    return this.boardColumns.some((c) => c.id === status) ? status : this.defaultBoardColumnId();
  }

  private uniqueBoardColumnId(label: string): string {
    const base = label
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "column";
    const existing = new Set(this.boardColumns.map((c) => c.id));
    if (!existing.has(base)) return base;
    let suffix = 2;
    while (existing.has(`${base}-${suffix}`)) suffix += 1;
    return `${base}-${suffix}`;
  }

  private async ensureBoardColumns(): Promise<void> {
    const now = nowTimestamp();
    // Default columns are only seeded when no board columns exist at all (a fresh database).
    // If board columns exist, user deletions must be preserved across restarts.
    if (this.boardColumns.length === 0) {
      const initialColumns: BoardColumnDefinition[] = DEFAULT_BOARD_COLUMN_SEEDS.map((seed) => ({
        id: seed.id,
        label: seed.label,
        sortOrder: seed.sortOrder,
        mapsToStatus: seed.mapsToStatus,
        createdAt: now,
        updatedAt: now
      }));
      await this.store.bulkPut("boardColumns", initialColumns);
      this.boardColumns = initialColumns;
      return;
    }

    // Migration: default columns created before lane→status mappings existed
    // pick up their seed mapping. Completion mappings are retired everywhere:
    // moving a card only organizes active work, while Done archives it.
    const seedStatusById = new Map(DEFAULT_BOARD_COLUMN_SEEDS.map((s) => [s.id, s.mapsToStatus]));
    const activeMappingFixes = this.boardColumns
      .filter((c) => c.mapsToStatus === undefined && seedStatusById.get(c.id))
      .map((c) => ({ ...c, mapsToStatus: seedStatusById.get(c.id), updatedAt: now }));
    const retiredCompletionMappings = this.boardColumns
      .filter((c) => c.mapsToStatus === "complete")
      .map((c) => ({ ...c, mapsToStatus: undefined, updatedAt: now }));
    const mappingFixes = [...activeMappingFixes, ...retiredCompletionMappings];
    if (mappingFixes.length) {
      await this.store.bulkPut("boardColumns", this.plainRecords(mappingFixes));
      for (const column of mappingFixes) {
        const idx = this.boardColumns.findIndex((c) => c.id === column.id);
        if (idx >= 0) this.boardColumns[idx] = column;
      }
    }

    const migratedTasks = this.tasks
      .filter((task) => !task.boardColumnId)
      .map((task) => ({ ...task, boardColumnId: this.defaultBoardColumnIdForStatus(task.status) }));
    if (migratedTasks.length) {
      const persistedTasks = this.plainRecords(migratedTasks);
      await this.store.bulkPut("tasks", persistedTasks);
      for (const task of migratedTasks) {
        const idx = this.tasks.findIndex((t) => t.id === task.id);
        if (idx >= 0) this.tasks[idx] = task;
      }
    }
  }

  /**
   * Collapse legacy workflow-stage statuses into "open" (see normalizeTaskStatus).
   * Must run after ensureBoardColumns so tasks that still lacked a boardColumnId
   * got their column derived from the original status first.
   */
  private async migrateTaskStatuses(): Promise<void> {
    const migrated = this.tasks
      .filter((task) => task.status !== normalizeTaskStatus(task.status))
      .map((task) => ({ ...task, status: normalizeTaskStatus(task.status) }));
    if (!migrated.length) return;
    await this.store.bulkPut("tasks", this.plainRecords(migrated));
    for (const task of migrated) {
      const idx = this.tasks.findIndex((t) => t.id === task.id);
      if (idx >= 0) this.tasks[idx] = task;
    }
  }

  // --- rich-text migration ----------------------------------------------------

  /** Collections this migration touches, in the order the summary lists them. */
  private richTextCollections(): CollectionName[] {
    return COLLECTION_NAMES.filter((name) => name in RICH_TEXT_MIGRATION_FIELDS);
  }

  /** Note what still needs converting. Pure: nothing is written here. */
  private detectRichTextMigration(): void {
    const collections: Record<string, readonly unknown[]> = {};
    for (const name of this.richTextCollections()) collections[name] = this.stateList(name);
    const report = planRichTextMigration(collections);
    this.pendingRichTextMigration = migrationReportIsEmpty(report) ? undefined : report;
  }

  /**
   * Convert every remaining legacy value and write it back.
   *
   * Callers must have saved a backup first — `RichTextMigrationDialog` will not
   * reach this without one. Idempotent: records already holding a document are
   * skipped, so an interrupted run simply resumes.
   */
  async runRichTextMigration(): Promise<RichTextMigrationReport> {
    const report = emptyMigrationReport();

    for (const name of this.richTextCollections()) {
      const list = this.stateList(name) as unknown as Record<string, unknown>[];
      const converted: { index: number; record: Record<string, unknown> }[] = [];

      list.forEach((record, index) => {
        const result = migrateRecordRichText(name, this.plainRecord(record));
        if (!result) return;
        converted.push({ index, record: result.record });
        report.records++;
        report.values += result.values;
        report.checklistItems += result.checklistItems;
        report.byCollection[name] = (report.byCollection[name] ?? 0) + result.values;
      });

      if (!converted.length) continue;
      // Persist before touching the in-memory list: if the write throws, the
      // screen still matches what is on disk and the migration can be retried.
      await this.store.bulkPut(name, converted.map((c) => c.record) as never);
      for (const { index, record } of converted) list[index] = record;
    }

    if (!migrationReportIsEmpty(report)) {
      const entry = this.buildActivityEntry(
        "system",
        "richTextMigration",
        "updated",
        describeMigrationReport(report)
      );
      await this.store.mutate([putOp("activityEntries", entry)]);
      this.activityEntries.push(entry);
    }

    this.pendingRichTextMigration = undefined;
    this.richTextMigrationResult = report;
    return report;
  }

  /** Remove task fields retired from the product, including data from local pre-change records. */
  private async removeRetiredTaskFields(): Promise<void> {
    type LegacyTask = Task & { waitingOn?: unknown; waitingReason?: unknown; followUpDate?: unknown };
    const migrated = this.tasks
      .filter((task) => {
        const legacy = task as LegacyTask;
        return "waitingOn" in legacy || "waitingReason" in legacy || "followUpDate" in legacy;
      })
      .map((task) => {
        const legacy = { ...(task as LegacyTask) };
        delete legacy.waitingOn;
        delete legacy.waitingReason;
        delete legacy.followUpDate;
        return legacy as Task;
      });
    if (!migrated.length) return;
    await this.store.bulkPut("tasks", this.plainRecords(migrated));
    for (const task of migrated) {
      const idx = this.tasks.findIndex((current) => current.id === task.id);
      if (idx >= 0) this.tasks[idx] = task;
    }
  }

  // --- generic persistence helpers -------------------------------------------
  // Record, activity entry, and backup-change counter are written in ONE
  // atomic mutate() batch, so the audit trail can never diverge from the data.
  async putRecord<K extends CollectionName>(
    name: K,
    record: CollectionTypes[K],
    activity?: { actionType: string; summary: string; entityType?: string }
  ): Promise<void> {
    this.saveStatus = "saving";
    try {
      const persisted = name === "tasks" ? this.stampColumnEntry(this.plainRecord(record) as Task) as CollectionTypes[K] : this.plainRecord(record);
      const entry = activity
        ? this.buildActivityEntry(activity.entityType ?? name, persisted.id, activity.actionType, activity.summary)
        : undefined;
      const nextMeta = this.bumpedMeta(activity?.actionType);
      const ops: MutationOp[] = [putOp(name, persisted)];
      if (entry) ops.push(putOp("activityEntries", entry));
      if (nextMeta) ops.push({ kind: "saveMeta", meta: nextMeta });
      await this.store.mutate(ops);

      const list = this.stateList(name);
      const idx = list.findIndex((r) => r.id === persisted.id);
      if (idx >= 0) list[idx] = persisted;
      else list.push(persisted);
      if (entry) this.activityEntries.push(entry);
      if (nextMeta) this.meta = nextMeta;
      this.saveStatus = "saved";
    } catch (e) {
      this.saveStatus = "error";
      this.toast(`Save failed: ${e instanceof Error ? e.message : String(e)}`, "error");
      throw e;
    }
  }

  async deleteRecord(name: CollectionName, id: string, summary: string): Promise<void> {
    this.saveStatus = "saving";
    try {
      const entry = this.buildActivityEntry(name, id, "deleted", summary);
      const nextMeta = this.bumpedMeta("deleted");
      const ops: MutationOp[] = [deleteOp(name, id), putOp("activityEntries", entry)];
      if (nextMeta) ops.push({ kind: "saveMeta", meta: nextMeta });
      await this.store.mutate(ops);

      const list = this.stateList(name) as { id: string }[];
      const idx = list.findIndex((r) => r.id === id);
      if (idx >= 0) list.splice(idx, 1);
      this.activityEntries.push(entry);
      if (nextMeta) this.meta = nextMeta;
      this.saveStatus = "saved";
    } catch (e) {
      this.saveStatus = "error";
      this.toast(`Delete failed: ${e instanceof Error ? e.message : String(e)}`, "error");
      throw e;
    }
  }

  private buildActivityEntry(entityType: string, entityId: string, actionType: string, summary: string): ActivityEntry {
    return {
      id: newId(),
      entityType,
      entityId,
      actionType,
      timestamp: nowTimestamp(),
      summary,
      sessionId: this.sessionId
    };
  }

  /**
   * Delete activity entries older than the retention window (startup
   * maintenance). One summary entry records the prune. Never blocks startup:
   * a failed prune is a warning, not an initialization error.
   */
  async pruneActivityEntries(): Promise<void> {
    try {
      const retentionDays = this.settings.activityRetentionDays;
      const ids = expiredActivityEntryIds(this.activityEntries, this.today, retentionDays);
      if (ids.length === 0) return;
      const entry = this.buildActivityEntry(
        "system",
        "activity",
        "maintenance",
        `Pruned ${ids.length} activity entr${ids.length === 1 ? "y" : "ies"} older than ${retentionDays} days`
      );
      const ops: MutationOp[] = ids.map((id) => deleteOp("activityEntries", id));
      ops.push(putOp("activityEntries", entry));
      await this.store.mutate(ops);
      const removed = new Set(ids);
      this.activityEntries = this.activityEntries.filter((e) => !removed.has(e.id));
      this.activityEntries.push(entry);
    } catch (e) {
      console.warn("Activity prune failed", e);
    }
  }

  /** Standalone activity write for non-cascading events (imports, backups). */
  private async recordActivity(entityType: string, entityId: string, actionType: string, summary: string): Promise<void> {
    const entry = this.buildActivityEntry(entityType, entityId, actionType, summary);
    await this.store.put("activityEntries", entry);
    this.activityEntries.push(entry);
  }

  /**
   * Next meta with the backup-change counter bumped, or undefined when the
   * action type is not a data mutation. Callers include it in their mutate()
   * batch and assign it to this.meta only after the batch commits.
   */
  private bumpedMeta(actionType?: string): StoreMeta | undefined {
    if (actionType && !MUTATING_ACTIVITY.has(actionType)) return undefined;
    return { ...($state.snapshot(this.meta) as StoreMeta), changesSinceBackup: this.meta.changesSinceBackup + 1 };
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    this.saveStatus = "saving";
    try {
      const persisted = this.plainRecord(settings);
      const entry = this.buildActivityEntry("settings", "settings", "updated", "Updated application settings");
      const nextMeta = this.bumpedMeta("updated");
      const ops: MutationOp[] = [{ kind: "saveSettings", settings: persisted }, putOp("activityEntries", entry)];
      if (nextMeta) ops.push({ kind: "saveMeta", meta: nextMeta });
      await this.store.mutate(ops);
      this.settings = persisted;
      this.activityEntries.push(entry);
      if (nextMeta) this.meta = nextMeta;
      this.saveStatus = "saved";
    } catch (e) {
      this.saveStatus = "error";
      this.toast(`Settings save failed: ${e instanceof Error ? e.message : String(e)}`, "error");
      throw e;
    }
  }

  // --- competency service -----------------------------------------------------
  async createCompetency(code: string, name: string): Promise<void> {
    const trimmedCode = code.trim();
    const trimmedName = name.trim();
    if (!trimmedCode) throw new Error("Competency code is required.");
    if (this.competencies.some((c) => c.code.toLowerCase() === trimmedCode.toLowerCase())) {
      throw new Error("A competency with that code already exists.");
    }
    const now = nowTimestamp();
    const competency: Competency = {
      id: newId(),
      code: trimmedCode,
      name: trimmedName || undefined,
      active: true,
      createdAt: now,
      updatedAt: now
    };
    await this.putRecord("competencies", competency, {
      actionType: "created",
      summary: `Created competency "${competency.code}"`
    });
  }

  async updateCompetency(id: string, code: string, name: string): Promise<void> {
    const competency = this.competencies.find((c) => c.id === id);
    if (!competency) throw new Error("Competency not found.");
    const trimmedCode = code.trim();
    const trimmedName = name.trim();
    if (!trimmedCode) throw new Error("Competency code is required.");
    if (this.competencies.some((c) => c.id !== id && c.code.toLowerCase() === trimmedCode.toLowerCase())) {
      throw new Error("A competency with that code already exists.");
    }
    if (competency.code === trimmedCode && (competency.name ?? "") === trimmedName) return;
    await this.putRecord(
      "competencies",
      { ...competency, code: trimmedCode, name: trimmedName || undefined, updatedAt: nowTimestamp() },
      { actionType: "updated", summary: `Updated competency "${trimmedCode}"` }
    );
  }

  async setCompetencyActive(id: string, active: boolean): Promise<void> {
    const competency = this.competencies.find((c) => c.id === id);
    if (!competency) throw new Error("Competency not found.");
    if (competency.active === active) return;
    await this.putRecord(
      "competencies",
      { ...competency, active, updatedAt: nowTimestamp() },
      {
        actionType: active ? "restored" : "archived",
        summary: `${active ? "Reactivated" : "Deactivated"} competency "${competency.code}"`
      }
    );
  }

  // --- board column service ---------------------------------------------------
  async createBoardColumn(label: string): Promise<void> {
    const trimmed = label.trim();
    if (!trimmed) throw new Error("Column name is required.");
    if (this.boardColumns.some((c) => c.label.toLowerCase() === trimmed.toLowerCase())) {
      throw new Error("A board column with that name already exists.");
    }
    const now = nowTimestamp();
    const column: BoardColumnDefinition = {
      id: this.uniqueBoardColumnId(trimmed),
      label: trimmed,
      sortOrder:
        this.boardColumns.reduce((max, c) => Math.max(max, Number.isFinite(c.sortOrder) ? c.sortOrder : 0), 0) + 10,
      createdAt: now,
      updatedAt: now
    };
    await this.putRecord("boardColumns", column, {
      actionType: "created",
      summary: `Created board column "${column.label}"`
    });
  }

  async renameBoardColumn(id: string, label: string): Promise<void> {
    const trimmed = label.trim();
    if (!trimmed) throw new Error("Column name is required.");
    const column = this.boardColumns.find((c) => c.id === id);
    if (!column) throw new Error("Board column not found.");
    if (this.boardColumns.some((c) => c.id !== id && c.label.toLowerCase() === trimmed.toLowerCase())) {
      throw new Error("A board column with that name already exists.");
    }
    if (column.label === trimmed) return;
    await this.putRecord(
      "boardColumns",
      { ...column, label: trimmed, updatedAt: nowTimestamp() },
      { actionType: "updated", summary: `Renamed board column "${column.label}" to "${trimmed}"` }
    );
  }

  async setBoardColumnStatusMapping(id: string, mapsToStatus: Task["status"] | undefined): Promise<void> {
    const column = this.boardColumns.find((c) => c.id === id);
    if (!column) throw new Error("Board column not found.");
    if (column.mapsToStatus === mapsToStatus) return;
    await this.putRecord(
      "boardColumns",
      { ...column, mapsToStatus, updatedAt: nowTimestamp() },
      {
        actionType: "updated",
        summary: `Board column "${column.label}" now ${mapsToStatus ? `marks tasks ${statusLabel(mapsToStatus)}` : "leaves task status unchanged"}`
      }
    );
  }

  async deleteBoardColumn(id: string): Promise<void> {
    const column = this.boardColumns.find((c) => c.id === id);
    if (!column) throw new Error("Board column not found.");
    if (this.activeBoardColumns.length <= 1) throw new Error("At least one board column is required.");
    const taskCount = this.boardColumnTaskCount(id);
    if (taskCount > 0) throw new Error("Move all active tasks out of this column before deleting it.");

    const orphanedTasks = this.tasks.filter((t) => (t.isArchived || t.status === "cancelled") && this.taskBoardColumnId(t) === id);
    if (orphanedTasks.length > 0) {
      const defaultId = this.defaultBoardColumnId();
      const updated = orphanedTasks.map((t) => ({ ...t, boardColumnId: defaultId, updatedAt: nowTimestamp() }));
      await this.store.bulkPut("tasks", this.plainRecords(updated));
      for (const t of updated) {
        const idx = this.tasks.findIndex(existing => existing.id === t.id);
        if (idx >= 0) this.tasks[idx] = t;
      }
    }

    await this.deleteRecord("boardColumns", id, `Deleted board column "${column.label}"`);
  }

  async moveBoardColumn(id: string, offset: -1 | 1): Promise<void> {
    const ordered = this.boardColumnList;
    const idx = ordered.findIndex((c) => c.id === id);
    const other = ordered[idx + offset];
    const current = ordered[idx];
    if (!current || !other) return;
    await this.reorderBoardColumns(
      ordered.map((column) => (column.id === current.id ? other : column.id === other.id ? current : column)),
      { entityId: current.id, summary: `Reordered board column "${current.label}"` }
    );
  }

  async reorderBoardColumn(draggedId: string, targetId: string, position: "before" | "after"): Promise<void> {
    if (draggedId === targetId) return;
    const withoutDragged = this.boardColumnList.filter((column) => column.id !== draggedId);
    const dragged = this.boardColumns.find((column) => column.id === draggedId);
    if (!dragged) return;
    const targetIndex = withoutDragged.findIndex((column) => column.id === targetId);
    if (targetIndex < 0) return;
    const insertAt = targetIndex + (position === "after" ? 1 : 0);
    const ordered = [...withoutDragged.slice(0, insertAt), dragged, ...withoutDragged.slice(insertAt)];
    await this.reorderBoardColumns(ordered, {
      entityId: dragged.id,
      summary: `Reordered board column "${dragged.label}"`
    });
  }

  private async reorderBoardColumns(
    ordered: BoardColumnDefinition[],
    activity: { entityId: string; summary: string }
  ): Promise<void> {
    const now = nowTimestamp();
    const updated = ordered.map((column, index) => ({
      ...column,
      sortOrder: (index + 1) * 10,
      updatedAt: now
    }));
    this.saveStatus = "saving";
    try {
      const entry = this.buildActivityEntry("boardColumns", activity.entityId, "updated", activity.summary);
      const nextMeta = this.bumpedMeta("updated");
      const ops: MutationOp[] = this.plainRecords(updated).map((column) => putOp("boardColumns", column));
      ops.push(putOp("activityEntries", entry));
      if (nextMeta) ops.push({ kind: "saveMeta", meta: nextMeta });
      await this.store.mutate(ops);

      for (const column of updated) {
        const idx = this.boardColumns.findIndex((c) => c.id === column.id);
        if (idx >= 0) this.boardColumns[idx] = column;
      }
      this.activityEntries.push(entry);
      if (nextMeta) this.meta = nextMeta;
      this.saveStatus = "saved";
    } catch (e) {
      this.saveStatus = "error";
      this.toast(`Save failed: ${e instanceof Error ? e.message : String(e)}`, "error");
      throw e;
    }
  }

  // --- recurring tasks (plan section 23) ------------------------------------
  private generatingRecurring = false;

  /**
   * Create the cards recurring tasks are due to produce (rules in
   * domain/rules/recurrence.ts). Runs at startup, when the date rolls over,
   * and after a recurring task is saved. Each recurring task commits in one
   * atomic batch: its new cards, their activity entries, the backup counter,
   * and the high-water mark that stops the same occurrence being made twice.
   * Returns how many cards were created; never throws, so a failure here
   * cannot stop the app from opening.
   */
  async generateRecurringTasks(): Promise<number> {
    if (this.generatingRecurring) return 0;
    this.generatingRecurring = true;
    let created = 0;
    try {
      const existingKeys = new Set(
        this.tasks.map((t) => t.recurrenceInstanceKey).filter((key): key is string => Boolean(key))
      );
      const boardColumnId = this.defaultBoardColumnId();
      for (const item of planRecurringTasks(this.recurringTasks, existingKeys, this.today)) {
        const source = item.recurringTask;
        // A person or project deleted since the schedule was written is dropped, not carried as a dangling id.
        const employeeId = this.employees.some((e) => e.id === source.employeeId && e.activeStatus === "active")
          ? source.employeeId
          : undefined;
        const projectId = this.projects.some((p) => p.id === source.projectId && !p.isArchived)
          ? source.projectId
          : undefined;
        const columnOrders = this.tasks
          .filter((t) => this.taskBoardColumnId(t) === boardColumnId && !t.isArchived)
          .map((t) => t.boardOrder);
        const newTasks: Task[] = [];
        for (const dueDate of item.dueDates) {
          const task = this.createTask({
            title: source.title,
            description: source.description?.trim() ? richTextFromPlainText(source.description) : undefined,
            priority: source.priority,
            employeeId,
            projectId,
            tags: [...source.tags],
            dueDate,
            boardColumnId,
            recurrenceTemplateId: source.id,
            recurrenceInstanceKey: recurrenceInstanceKey(source.id, dueDate)
          });
          task.boardOrder = orderForAppend([...columnOrders, ...newTasks.map((t) => t.boardOrder)]);
          newTasks.push(task);
        }
        const updatedSource: RecurringTask = {
          ...this.plainRecord(source),
          lastGeneratedDueDate: item.generatedThrough
        };
        const entries = newTasks.map((task) =>
          this.buildActivityEntry(
            "tasks",
            task.id,
            "created",
            `Created recurring task "${task.title}" due ${formatDate(task.dueDate)}`
          )
        );
        const nextMeta = newTasks.length > 0 ? this.bumpedMeta("created") : undefined;
        const ops: MutationOp[] = [
          ...newTasks.map((task) => putOp("tasks", this.plainRecord(task))),
          putOp("recurringTasks", updatedSource),
          ...entries.map((entry) => putOp("activityEntries", entry))
        ];
        if (nextMeta) ops.push({ kind: "saveMeta", meta: nextMeta });
        this.saveStatus = "saving";
        await this.store.mutate(ops);

        this.tasks.push(...newTasks);
        const idx = this.recurringTasks.findIndex((r) => r.id === source.id);
        if (idx >= 0) this.recurringTasks[idx] = updatedSource;
        this.activityEntries.push(...entries);
        if (nextMeta) this.meta = nextMeta;
        this.saveStatus = "saved";
        created += newTasks.length;
      }
      if (created > 0) this.toast(`Added ${created} recurring task${created === 1 ? "" : "s"} to the board`, "info");
    } catch (e) {
      this.saveStatus = "error";
      this.toast(`Recurring tasks could not be created: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      this.generatingRecurring = false;
    }
    return created;
  }

  /** Save a recurring task, then create any card its schedule already calls for. */
  async saveRecurringTask(record: RecurringTask, isNew: boolean): Promise<void> {
    await this.putRecord("recurringTasks", record, {
      actionType: isNew ? "created" : "updated",
      summary: `${isNew ? "Added" : "Updated"} recurring task "${record.title}"`
    });
    await this.generateRecurringTasks();
  }

  // --- task service -----------------------------------------------------------
  createTask(partial: Partial<Task> & { title: string }): Task {
    const now = nowTimestamp();
    const status = partial.status ?? "open";
    const boardColumnId = partial.boardColumnId ?? this.defaultBoardColumnId();
    return {
      id: newId(),
      status,
      boardColumnId,
      columnEnteredAt: now,
      priority: "normal",
      performanceInputCreated: false,
      tags: [],
      boardOrder: orderForAppend(
        this.tasks.filter((t) => this.taskBoardColumnId(t) === boardColumnId && !t.isArchived).map((t) => t.boardOrder)
      ),
      createdAt: now,
      updatedAt: now,
      isArchived: false,
      ...partial,
      title: partial.title.trim()
    };
  }

  async saveNewTask(task: Task): Promise<void> {
    await this.putRecord("tasks", task, { actionType: "created", summary: `Created task "${task.title}"` });
  }

  async updateTask(task: Task, summary = `Updated task "${task.title}"`, actionType = "updated"): Promise<void> {
    const updated = { ...task, updatedAt: nowTimestamp() };
    await this.putRecord("tasks", updated, { actionType, summary });
  }

  /**
   * Apply one change to many tasks (rules in domain/rules/bulkTasks.ts). Every
   * changed task, its activity entry, and the backup counter commit in one
   * atomic batch, so a bulk change either happens to all of them or to none.
   * Tasks the change does not affect are left alone. Returns how many changed
   * and offers an Undo that restores every one of them as it was.
   */
  async bulkUpdateTasks(taskIds: string[], change: BulkTaskChange): Promise<number> {
    const wanted = new Set(taskIds);
    const targets = this.tasks.filter((t) => wanted.has(t.id) && !t.isArchived);
    if (targets.length === 0) return 0;
    const now = nowTimestamp();
    const ordersByColumn = new Map<string, number[]>();
    for (const task of this.tasks) {
      if (task.isArchived) continue;
      const columnId = this.taskBoardColumnId(task);
      ordersByColumn.set(columnId, [...(ordersByColumn.get(columnId) ?? []), task.boardOrder]);
    }
    const phrase = bulkChangePhrase(change, {
      column: (id) => this.boardColumnLabel(id),
      employee: (id) => this.employeeName(id),
      priority: (p) => priorityLabel(p),
      date: (d) => formatDate(d)
    });

    const changes: { before: Task; after: Task }[] = [];
    // Board order first, so several cards moved into a lane keep their relative order.
    for (const task of [...targets].sort((a, b) => a.boardOrder - b.boardOrder)) {
      const after = applyBulkTaskChange(this.plainRecord(task), change, {
        today: this.today,
        now,
        columns: this.plainRecords(this.activeBoardColumns),
        columnIdOf: (t) => this.taskBoardColumnId(t),
        orderForAppend,
        ordersByColumn
      });
      if (after) changes.push({ before: this.plainRecord(task), after });
    }
    if (changes.length === 0) return 0;

    await this.putTaskBatch(
      changes.map(({ before, after }) => ({
        task: after,
        actionType: bulkChangeAction(change, before, after),
        summary: `"${after.title}" ${phrase}`
      }))
    );
    const n = changes.length;
    this.toast(`${n} task${n === 1 ? "" : "s"} ${phrase}`, "success", async () => {
      const restoredAt = nowTimestamp();
      await this.putTaskBatch(
        changes.map(({ before }) => ({
          task: { ...before, updatedAt: restoredAt },
          actionType: change.kind === "done" ? "reopened" : "updated",
          summary: `Reverted bulk change to "${before.title}"`
        }))
      );
    });
    return n;
  }

  /**
   * Create several tasks at once (meeting action items): every task, its
   * activity entry, and the backup counter commit in one batch, cards land at
   * the bottom of their column in the order given, and one Undo removes them all.
   */
  async createTasks(partials: (Partial<Task> & { title: string })[], summary: (task: Task) => string): Promise<Task[]> {
    if (partials.length === 0) return [];
    const created: Task[] = [];
    for (const partial of partials) {
      const task = this.createTask(partial);
      const columnId = this.taskBoardColumnId(task);
      task.boardOrder = orderForAppend([
        ...this.tasks.filter((t) => !t.isArchived && this.taskBoardColumnId(t) === columnId).map((t) => t.boardOrder),
        ...created.filter((t) => this.taskBoardColumnId(t) === columnId).map((t) => t.boardOrder)
      ]);
      created.push(task);
    }
    await this.putTaskBatch(created.map((task) => ({ task, actionType: "created", summary: summary(task) })));
    const n = created.length;
    this.toast(`Created ${n} task${n === 1 ? "" : "s"}`, "success", async () => {
      // Undo of a creation the user just made: remove exactly those tasks.
      this.saveStatus = "saving";
      try {
        const ids = new Set(created.map((t) => t.id));
        const entries = created.map((t) => this.buildActivityEntry("tasks", t.id, "deleted", `Undid creating task "${t.title}"`));
        const nextMeta = this.bumpedMeta("deleted");
        const ops: MutationOp[] = [
          ...created.map((t) => deleteOp("tasks", t.id)),
          ...entries.map((entry) => putOp("activityEntries", entry))
        ];
        if (nextMeta) ops.push({ kind: "saveMeta", meta: nextMeta });
        await this.store.mutate(ops);
        this.tasks = this.tasks.filter((t) => !ids.has(t.id));
        this.activityEntries.push(...entries);
        if (nextMeta) this.meta = nextMeta;
        this.saveStatus = "saved";
      } catch (e) {
        this.saveStatus = "error";
        this.toast(`Undo failed: ${e instanceof Error ? e.message : String(e)}`, "error");
      }
    });
    return created;
  }

  /** Stamps `columnEnteredAt` when a task is new or changes board column (rule in domain/rules/columnAge.ts). */
  private stampColumnEntry(task: Task): Task {
    const previous = this.tasks.find((t) => t.id === task.id);
    return withColumnEntry(
      previous,
      previous ? this.taskBoardColumnId(previous) : undefined,
      task,
      this.taskBoardColumnId(task),
      nowTimestamp()
    );
  }

  /** Writes several tasks with their activity entries and one backup-counter bump, atomically. */
  private async putTaskBatch(items: { task: Task; actionType: string; summary: string }[]): Promise<void> {
    this.saveStatus = "saving";
    try {
      items = items.map((item) => ({ ...item, task: this.stampColumnEntry(this.plainRecord(item.task)) }));
      const entries = items.map((item) => this.buildActivityEntry("tasks", item.task.id, item.actionType, item.summary));
      const nextMeta = this.bumpedMeta("updated");
      const ops: MutationOp[] = [
        ...items.map((item) => putOp("tasks", this.plainRecord(item.task))),
        ...entries.map((entry) => putOp("activityEntries", entry))
      ];
      if (nextMeta) ops.push({ kind: "saveMeta", meta: nextMeta });
      await this.store.mutate(ops);
      for (const item of items) {
        const idx = this.tasks.findIndex((t) => t.id === item.task.id);
        if (idx >= 0) this.tasks[idx] = item.task;
        else this.tasks.push(item.task);
      }
      this.activityEntries.push(...entries);
      if (nextMeta) this.meta = nextMeta;
      this.saveStatus = "saved";
    } catch (e) {
      this.saveStatus = "error";
      this.toast(`Save failed: ${e instanceof Error ? e.message : String(e)}`, "error");
      throw e;
    }
  }

  /** Replace the Tasks page's saved views (they live in settings, so they travel with backups). */
  async saveBoardViews(views: SavedBoardView[]): Promise<void> {
    await this.saveSettings({ ...this.plainRecord(this.settings), savedBoardViews: views });
  }

  /** Move a card to a lane, following only active Open/Waiting mappings. */
  async moveTaskToBoardColumn(task: Task, boardColumnId: string, boardOrder: number): Promise<Task> {
    const prev = this.taskBoardColumnId(task);
    const column = this.boardColumns.find((c) => c.id === boardColumnId);
    const statusChange = statusChangeForLaneMove(task, column, nowTimestamp());
    const updated: Task = { ...task, ...statusChange, boardColumnId, boardOrder, updatedAt: nowTimestamp() };
    const moveText = `Moved "${task.title}" from ${this.boardColumnLabel(prev)} to ${this.boardColumnLabel(boardColumnId)}`;
    await this.putRecord("tasks", updated, {
      actionType: statusChange ? "status_changed" : "updated",
      summary: statusChange ? `${moveText} (status: ${statusLabel(updated.status)})` : moveText
    });
    return updated;
  }

  /** Both calendar and planner change only the due date, never the workflow lane. */
  async rescheduleTask(original: Task, dueDate: string | undefined, offerUndo = true): Promise<void> {
    const task = this.tasks.find(t => t.id === original.id);
    if (!task || task.isArchived || task.dueDate !== original.dueDate || task.status === "cancelled") {
      this.toast("Task changed. Check its current due date before rescheduling.", "info");
      return;
    }
    if (task.dueDate === dueDate) return;
    if (dueDate && (!isValidIsoDate(dueDate) || (task.startDate && dueDate < task.startDate))) {
      this.toast("Choose a valid due date on or after the task start date.", "error");
      return;
    }
    const previous = task.dueDate;
    const updated: Task = { ...task, dueDate, updatedAt: nowTimestamp() };
    await this.putRecord("tasks", updated, {
      actionType: "updated",
      summary: dueDate
        ? `Rescheduled "${task.title}" to ${formatDate(dueDate)}`
        : `Removed due date from "${task.title}"`
    });
    if (offerUndo) {
      this.toast(dueDate ? `“${task.title}” due ${formatDate(dueDate)}` : `Cleared due date for “${task.title}”`,
        "success", () => this.rescheduleTask(updated, previous, false));
    }
  }

  async markTaskDone(task: Task): Promise<Task> {
    const before = $state.snapshot(task) as Task;
    const updated: Task = {
      ...task,
      status: "complete",
      completedDate: this.today,
      waitingSince: undefined,
      isArchived: true,
      updatedAt: nowTimestamp()
    };
    await this.putRecord("tasks", updated, {
      actionType: "completed",
      summary: `Marked "${task.title}" done and archived it`
    });
    this.toast(`Moved "${task.title}" to Archive`, "success", async () => {
      await this.putRecord("tasks", { ...before, updatedAt: nowTimestamp() }, { actionType: "reopened", summary: `Reopened "${before.title}"` });
    });
    return updated;
  }

  async deleteTask(taskOrId: Task | string): Promise<void> {
    const task = typeof taskOrId === "string" ? this.tasks.find((t) => t.id === taskOrId) : taskOrId;
    if (!task) return;
    this.saveStatus = "saving";
    try {
      const id = task.id;
      const relatedNotes = this.taskNotes.filter((note) => note.taskId === id);
      const relatedChecklistItems = this.checklistItems.filter((item) => item.taskId === id);
      const updatedAt = nowTimestamp();

      const unlink = <T extends { relatedTaskId?: string }>(records: T[]): T[] =>
        records
          .filter((record) => record.relatedTaskId === id)
          .map((record) => this.plainRecord({ ...record, relatedTaskId: undefined, updatedAt }));
      const unlinkedInputs = unlink(this.performanceInputs);
      const unlinkedLeave = unlink(this.leaveRecords);
      const unlinkedTelework = unlink(this.teleworkRecords);
      const unlinkedInteractions = unlink(this.employeeInteractions);
      const unlinkedQuickNotes = this.quickNotes
        .filter((note) => note.taskId === id)
        .map((note) => this.plainRecord({ ...note, taskId: undefined, updatedAt }));

      const entry = this.buildActivityEntry("tasks", id, "deleted", `Deleted task "${task.title}"`);
      const nextMeta = this.bumpedMeta("deleted");
      const ops: MutationOp[] = [
        ...relatedNotes.map((note) => deleteOp("taskNotes", note.id)),
        ...relatedChecklistItems.map((item) => deleteOp("checklistItems", item.id)),
        ...unlinkedInputs.map((record) => putOp("performanceInputs", record)),
        ...unlinkedLeave.map((record) => putOp("leaveRecords", record)),
        ...unlinkedTelework.map((record) => putOp("teleworkRecords", record)),
        ...unlinkedInteractions.map((record) => putOp("employeeInteractions", record)),
        ...unlinkedQuickNotes.map((record) => putOp("quickNotes", record)),
        deleteOp("tasks", id),
        putOp("activityEntries", entry)
      ];
      if (nextMeta) ops.push({ kind: "saveMeta", meta: nextMeta });
      await this.store.mutate(ops);

      this.taskNotes = this.taskNotes.filter((note) => note.taskId !== id);
      this.checklistItems = this.checklistItems.filter((item) => item.taskId !== id);
      this.performanceInputs = this.performanceInputs.map((record) =>
        record.relatedTaskId === id ? { ...record, relatedTaskId: undefined, updatedAt } : record
      );
      this.leaveRecords = this.leaveRecords.map((record) =>
        record.relatedTaskId === id ? { ...record, relatedTaskId: undefined, updatedAt } : record
      );
      this.teleworkRecords = this.teleworkRecords.map((record) =>
        record.relatedTaskId === id ? { ...record, relatedTaskId: undefined, updatedAt } : record
      );
      this.employeeInteractions = this.employeeInteractions.map((record) =>
        record.relatedTaskId === id ? { ...record, relatedTaskId: undefined, updatedAt } : record
      );
      this.quickNotes = this.quickNotes.map((note) =>
        note.taskId === id ? { ...note, taskId: undefined, updatedAt } : note
      );
      this.tasks = this.tasks.filter((t) => t.id !== id);

      this.activityEntries.push(entry);
      if (nextMeta) this.meta = nextMeta;
      this.saveStatus = "saved";
      this.toast(`Deleted "${task.title}"`, "success");
    } catch (e) {
      this.saveStatus = "error";
      this.toast(`Delete failed: ${e instanceof Error ? e.message : String(e)}`, "error");
      throw e;
    }
  }

  async deletePerformanceInput(inputOrId: PerformanceInput | string): Promise<void> {
    const input = typeof inputOrId === "string" ? this.performanceInputs.find((p) => p.id === inputOrId) : inputOrId;
    if (!input) return;
    this.saveStatus = "saving";
    try {
      const id = input.id;
      const updatedAt = nowTimestamp();
      const unlinkedAwards = this.awardRecords
        .filter((award) => award.relatedPerformanceInputIds.includes(id))
        .map((award) =>
          this.plainRecord({
            ...award,
            relatedPerformanceInputIds: award.relatedPerformanceInputIds.filter((inputId) => inputId !== id),
            updatedAt
          })
        );
      let updatedTask: Task | undefined;

      if (input.relatedTaskId) {
        const task = this.tasks.find((t) => t.id === input.relatedTaskId);
        const hasOtherInputForTask = this.performanceInputs.some(
          (record) => record.id !== id && record.relatedTaskId === input.relatedTaskId
        );
        if (task && task.performanceInputCreated && !hasOtherInputForTask) {
          updatedTask = this.plainRecord({ ...task, performanceInputCreated: false, updatedAt });
        }
      }

      const entry = this.buildActivityEntry(
        "performanceInputs",
        id,
        "deleted",
        `Deleted performance input for ${this.employeeName(input.employeeId)} (${formatDate(input.inputDate)})`
      );
      const nextMeta = this.bumpedMeta("deleted");
      const ops: MutationOp[] = [
        ...unlinkedAwards.map((award) => putOp("awardRecords", award)),
        ...(updatedTask ? [putOp("tasks", updatedTask)] : []),
        deleteOp("performanceInputs", id),
        putOp("activityEntries", entry)
      ];
      if (nextMeta) ops.push({ kind: "saveMeta", meta: nextMeta });
      await this.store.mutate(ops);

      this.awardRecords = this.awardRecords.map((award) =>
        award.relatedPerformanceInputIds.includes(id)
          ? { ...award, relatedPerformanceInputIds: award.relatedPerformanceInputIds.filter((inputId) => inputId !== id), updatedAt }
          : award
      );
      if (updatedTask) {
        this.tasks = this.tasks.map((task) => (task.id === updatedTask.id ? updatedTask : task));
      }
      this.performanceInputs = this.performanceInputs.filter((p) => p.id !== id);

      this.activityEntries.push(entry);
      if (nextMeta) this.meta = nextMeta;
      this.saveStatus = "saved";
      this.toast("Performance input deleted", "success");
    } catch (e) {
      this.saveStatus = "error";
      this.toast(`Delete failed: ${e instanceof Error ? e.message : String(e)}`, "error");
      throw e;
    }
  }

  // --- employee service ---------------------------------------------------------
  /** Everything deleteEmployee will remove or unlink, for the confirmation dialog. */
  employeeLinkedRecordCounts(employeeId: string) {
    return {
      performanceInputs: this.performanceInputs.filter((r) => r.employeeId === employeeId).length,
      trainingRecords: this.employeeTrainingRecords.filter((r) => r.employeeId === employeeId).length,
      leaveRecords: this.leaveRecords.filter((r) => r.employeeId === employeeId).length,
      teleworkRecords: this.teleworkRecords.filter((r) => r.employeeId === employeeId).length,
      travelRecords: this.travelRecords.filter((r) => r.employeeId === employeeId).length,
      awardRecords: this.awardRecords.filter((r) => r.employeeId === employeeId).length,
      interactions: this.employeeInteractions.filter((r) => r.employeeId === employeeId).length,
      notes: this.employeeNotes.filter((r) => r.employeeId === employeeId).length,
      linkedTasks: this.tasks.filter((t) => t.employeeId === employeeId).length,
      meetingAttendances: this.meetingNotes.filter((n) => n.attendeeEmployeeIds.includes(employeeId)).length,
      quickNoteLinks: this.quickNotes.filter((n) => n.employeeId === employeeId).length,
      projectLeads: this.projects.filter((p) => p.leadEmployeeId === employeeId).length,
      trainingAssignments: this.trainingRequirements.filter((r) => r.assignedEmployeeIds?.includes(employeeId)).length,
      recurringSchedules: this.recurringTasks.filter((r) => r.employeeId === employeeId).length
    };
  }

  /**
   * Permanently delete an employee together with the records that only exist
   * for them (performance inputs, training, leave, telework, awards, check-ins,
   * notes). Shared records survive: tasks, meeting notes, and recurring task
   * schedules are unlinked, and project lead / training-requirement assignments are cleared.
   */
  async deleteEmployee(employeeOrId: Employee | string): Promise<void> {
    const employee =
      typeof employeeOrId === "string" ? this.employees.find((e) => e.id === employeeOrId) : employeeOrId;
    if (!employee) return;
    this.saveStatus = "saving";
    try {
      const id = employee.id;
      const name = employee.displayName;
      const updatedAt = nowTimestamp();

      const inputs = this.performanceInputs.filter((r) => r.employeeId === id);
      const training = this.employeeTrainingRecords.filter((r) => r.employeeId === id);
      const leave = this.leaveRecords.filter((r) => r.employeeId === id);
      const telework = this.teleworkRecords.filter((r) => r.employeeId === id);
      const travel = this.travelRecords.filter((r) => r.employeeId === id);
      const awards = this.awardRecords.filter((r) => r.employeeId === id);
      const interactions = this.employeeInteractions.filter((r) => r.employeeId === id);
      const notes = this.employeeNotes.filter((r) => r.employeeId === id);

      // Tasks survive but lose the employee link; a task whose only performance
      // input was just deleted also gets its "input created" flag back (same
      // rule as deletePerformanceInput).
      const deletedInputIds = new Set(inputs.map((r) => r.id));
      const taskIdsWithDeletedInputs = new Set(
        inputs.map((r) => r.relatedTaskId).filter((tid): tid is string => Boolean(tid))
      );
      const survivingInputs = this.performanceInputs.filter((r) => r.employeeId !== id);
      const keepInputFlag = (t: Task) =>
        t.performanceInputCreated &&
        (!taskIdsWithDeletedInputs.has(t.id) || survivingInputs.some((p) => p.relatedTaskId === t.id));
      const updatedTasks = this.tasks
        .filter((t) => t.employeeId === id || (t.performanceInputCreated && taskIdsWithDeletedInputs.has(t.id)))
        .map((t) => ({
          ...t,
          employeeId: t.employeeId === id ? undefined : t.employeeId,
          performanceInputCreated: keepInputFlag(t),
          updatedAt
        }));

      const updatedAwards = this.awardRecords
        .filter((a) => a.employeeId !== id && a.relatedPerformanceInputIds.some((i) => deletedInputIds.has(i)))
        .map((a) => ({
          ...a,
          relatedPerformanceInputIds: a.relatedPerformanceInputIds.filter((i) => !deletedInputIds.has(i)),
          updatedAt
        }));

      const updatedMeetings = this.meetingNotes
        .filter((n) => n.attendeeEmployeeIds.includes(id))
        .map((n) => ({ ...n, attendeeEmployeeIds: n.attendeeEmployeeIds.filter((e) => e !== id), updatedAt }));

      const updatedQuickNotes = this.quickNotes
        .filter((n) => n.employeeId === id)
        .map((n) => ({ ...n, employeeId: undefined, updatedAt }));

      const updatedProjects = this.projects
        .filter((p) => p.leadEmployeeId === id)
        .map((p) => ({ ...p, leadEmployeeId: undefined, updatedAt }));

      const updatedRequirements = this.trainingRequirements
        .filter((r) => r.assignedEmployeeIds?.includes(id))
        .map((r) => ({ ...r, assignedEmployeeIds: r.assignedEmployeeIds!.filter((e) => e !== id), updatedAt }));

      // Schedules keep running, unassigned, like the tasks they already made.
      const updatedRecurring = this.recurringTasks
        .filter((r) => r.employeeId === id)
        .map((r) => ({ ...r, employeeId: undefined, updatedAt }));

      const entry = this.buildActivityEntry("employees", id, "deleted", `Deleted employee ${name} and their linked records`);
      const nextMeta = this.bumpedMeta("deleted");
      const ops: MutationOp[] = [
        ...inputs.map((r) => deleteOp("performanceInputs", r.id)),
        ...training.map((r) => deleteOp("employeeTrainingRecords", r.id)),
        ...leave.map((r) => deleteOp("leaveRecords", r.id)),
        ...telework.map((r) => deleteOp("teleworkRecords", r.id)),
        ...travel.map((r) => deleteOp("travelRecords", r.id)),
        ...awards.map((r) => deleteOp("awardRecords", r.id)),
        ...interactions.map((r) => deleteOp("employeeInteractions", r.id)),
        ...notes.map((r) => deleteOp("employeeNotes", r.id)),
        ...updatedTasks.map((t) => putOp("tasks", this.plainRecord(t))),
        ...updatedAwards.map((a) => putOp("awardRecords", this.plainRecord(a))),
        ...updatedMeetings.map((n) => putOp("meetingNotes", this.plainRecord(n))),
        ...updatedQuickNotes.map((n) => putOp("quickNotes", this.plainRecord(n))),
        ...updatedProjects.map((p) => putOp("projects", this.plainRecord(p))),
        ...updatedRequirements.map((r) => putOp("trainingRequirements", this.plainRecord(r))),
        ...updatedRecurring.map((r) => putOp("recurringTasks", this.plainRecord(r))),
        deleteOp("employees", id),
        putOp("activityEntries", entry)
      ];
      if (nextMeta) ops.push({ kind: "saveMeta", meta: nextMeta });
      await this.store.mutate(ops);

      this.performanceInputs = survivingInputs;
      this.employeeTrainingRecords = this.employeeTrainingRecords.filter((r) => r.employeeId !== id);
      this.leaveRecords = this.leaveRecords.filter((r) => r.employeeId !== id);
      this.teleworkRecords = this.teleworkRecords.filter((r) => r.employeeId !== id);
      this.travelRecords = this.travelRecords.filter((r) => r.employeeId !== id);
      this.employeeInteractions = this.employeeInteractions.filter((r) => r.employeeId !== id);
      this.employeeNotes = this.employeeNotes.filter((r) => r.employeeId !== id);
      this.awardRecords = this.awardRecords
        .filter((a) => a.employeeId !== id)
        .map((a) => updatedAwards.find((u) => u.id === a.id) ?? a);
      this.tasks = this.tasks.map((t) => updatedTasks.find((u) => u.id === t.id) ?? t);
      this.meetingNotes = this.meetingNotes.map((n) => updatedMeetings.find((u) => u.id === n.id) ?? n);
      this.quickNotes = this.quickNotes.map((n) => updatedQuickNotes.find((u) => u.id === n.id) ?? n);
      this.projects = this.projects.map((p) => updatedProjects.find((u) => u.id === p.id) ?? p);
      this.trainingRequirements = this.trainingRequirements.map(
        (r) => updatedRequirements.find((u) => u.id === r.id) ?? r
      );
      this.recurringTasks = this.recurringTasks.map((r) => updatedRecurring.find((u) => u.id === r.id) ?? r);
      this.employees = this.employees.filter((e) => e.id !== id);

      this.activityEntries.push(entry);
      if (nextMeta) this.meta = nextMeta;
      this.saveStatus = "saved";
      this.toast(`Deleted employee ${name}`, "success");
    } catch (e) {
      this.saveStatus = "error";
      this.toast(`Delete failed: ${e instanceof Error ? e.message : String(e)}`, "error");
      throw e;
    }
  }

  // --- project service ----------------------------------------------------------
  /** Records that reference a project and will be unlinked when it is deleted. */
  projectLinkedRecordCounts(projectId: string) {
    return {
      tasks: this.tasks.filter((t) => t.projectId === projectId).length,
      meetingNotes: this.meetingNotes.filter((n) => n.projectId === projectId).length,
      quickNotes: this.quickNotes.filter((n) => n.projectId === projectId).length,
      performanceInputs: this.performanceInputs.filter((p) => p.projectId === projectId).length,
      recurringSchedules: this.recurringTasks.filter((r) => r.projectId === projectId).length,
      travelRecords: this.travelRecords.filter((t) => t.projectId === projectId).length
    };
  }

  /**
   * Permanently delete a project. Tasks, meeting notes, performance inputs,
   * recurring task schedules, and trips that referenced it survive but are unlinked (their projectId is cleared),
   * so nothing is left pointing at a project that no longer exists.
   */
  async deleteProject(projectOrId: Project | string): Promise<void> {
    const project = typeof projectOrId === "string" ? this.projects.find((p) => p.id === projectOrId) : projectOrId;
    if (!project) return;
    this.saveStatus = "saving";
    try {
      const id = project.id;
      const name = project.name;
      const updatedAt = nowTimestamp();

      const updatedTasks = this.tasks.filter((t) => t.projectId === id).map((t) => ({ ...t, projectId: undefined, updatedAt }));

      const updatedMeetings = this.meetingNotes
        .filter((n) => n.projectId === id)
        .map((n) => ({ ...n, projectId: undefined, updatedAt }));

      const updatedInputs = this.performanceInputs
        .filter((p) => p.projectId === id)
        .map((p) => ({ ...p, projectId: undefined, updatedAt }));

      const updatedQuickNotes = this.quickNotes
        .filter((n) => n.projectId === id)
        .map((n) => ({ ...n, projectId: undefined, updatedAt }));

      const updatedRecurring = this.recurringTasks
        .filter((r) => r.projectId === id)
        .map((r) => ({ ...r, projectId: undefined, updatedAt }));

      const updatedTravel = this.travelRecords
        .filter((t) => t.projectId === id)
        .map((t) => ({ ...t, projectId: undefined, updatedAt }));

      const entry = this.buildActivityEntry("projects", id, "deleted", `Deleted project ${name}`);
      const nextMeta = this.bumpedMeta("deleted");
      const ops: MutationOp[] = [
        ...updatedTasks.map((t) => putOp("tasks", this.plainRecord(t))),
        ...updatedMeetings.map((n) => putOp("meetingNotes", this.plainRecord(n))),
        ...updatedInputs.map((p) => putOp("performanceInputs", this.plainRecord(p))),
        ...updatedQuickNotes.map((n) => putOp("quickNotes", this.plainRecord(n))),
        ...updatedRecurring.map((r) => putOp("recurringTasks", this.plainRecord(r))),
        ...updatedTravel.map((t) => putOp("travelRecords", this.plainRecord(t))),
        deleteOp("projects", id),
        putOp("activityEntries", entry)
      ];
      if (nextMeta) ops.push({ kind: "saveMeta", meta: nextMeta });
      await this.store.mutate(ops);

      this.tasks = this.tasks.map((t) => updatedTasks.find((u) => u.id === t.id) ?? t);
      this.meetingNotes = this.meetingNotes.map((n) => updatedMeetings.find((u) => u.id === n.id) ?? n);
      this.performanceInputs = this.performanceInputs.map((p) => updatedInputs.find((u) => u.id === p.id) ?? p);
      this.quickNotes = this.quickNotes.map((n) => updatedQuickNotes.find((u) => u.id === n.id) ?? n);
      this.recurringTasks = this.recurringTasks.map((r) => updatedRecurring.find((u) => u.id === r.id) ?? r);
      this.travelRecords = this.travelRecords.map((t) => updatedTravel.find((u) => u.id === t.id) ?? t);
      this.projects = this.projects.filter((p) => p.id !== id);

      this.activityEntries.push(entry);
      if (nextMeta) this.meta = nextMeta;
      this.saveStatus = "saved";
      this.toast(`Deleted project ${name}`, "success");
    } catch (e) {
      this.saveStatus = "error";
      this.toast(`Delete failed: ${e instanceof Error ? e.message : String(e)}`, "error");
      throw e;
    }
  }

  // --- training service ---------------------------------------------------------
  /**
   * Record a completion for one employee, creating the fact record on first
   * touch. Returns the pre-mutation record (undefined when newly created) so
   * callers can offer Undo.
   */
  async markTrainingComplete(employee: Employee, req: TrainingRequirement, completedDate: IsoDate): Promise<EmployeeTrainingRecord | undefined> {
    const existing = this.employeeTrainingRecords.find(
      (r) => r.employeeId === employee.id && r.trainingRequirementId === req.id
    );
    const before = existing ? ($state.snapshot(existing) as EmployeeTrainingRecord) : undefined;
    const now = nowTimestamp();
    const updated: EmployeeTrainingRecord = {
      id: existing?.id ?? newId(),
      employeeId: employee.id,
      trainingRequirementId: req.id,
      ...existing,
      completedDate,
      // Rolling requirements carry their expiration; fixed-date cycles are
      // governed by the requirement's due date instead.
      expirationDate: rollingExpiration(req, completedDate),
      status: "complete",
      createdAt: existing?.createdAt ?? now,
      updatedAt: now
    };
    await this.putRecord("employeeTrainingRecords", updated, {
      actionType: "completed",
      summary: `Marked ${req.name} complete for ${employee.displayName}`
    });
    return before;
  }

  async undoTrainingComplete(req: TrainingRequirement, current: EmployeeTrainingRecord, before: EmployeeTrainingRecord | undefined): Promise<void> {
    const restored: EmployeeTrainingRecord = before
      ? { ...before, updatedAt: nowTimestamp() }
      : { ...current, completedDate: undefined, expirationDate: undefined, status: "assigned", updatedAt: nowTimestamp() };
    await this.putRecord("employeeTrainingRecords", restored, {
      actionType: "updated",
      summary: `Undid completion of ${req.name} for ${this.employeeName(current.employeeId)}`
    });
  }

  // --- backup -----------------------------------------------------------------
  /**
   * Build the backup package without touching any state. The caller records it
   * as completed only after the browser accepts the download request.
   */
  async buildBackup(): Promise<BackupPackage> {
    const snapshot = await this.store.exportSnapshot();
    return createBackupPackage(snapshot);
  }

  /** Record an initiated backup download: reset the change counter and reminder. */
  async markBackupCompleted(pkg: BackupPackage): Promise<void> {
    const totalRecords = Object.values(pkg.integrity.recordCounts).reduce((a, b) => a + b, 0);
    const entry = this.buildActivityEntry("system", "backup", "exported", `Exported backup with ${totalRecords} records`);
    const nextMeta: StoreMeta = {
      ...($state.snapshot(this.meta) as StoreMeta),
      lastBackupAt: pkg.exportedAt,
      changesSinceBackup: 0
    };
    await this.store.mutate([putOp("activityEntries", entry), { kind: "saveMeta", meta: nextMeta }]);
    this.activityEntries.push(entry);
    this.meta = nextMeta;
  }

  async replaceDatabase(pkg: BackupPackage): Promise<void> {
    // Unwrap any $state proxy: IndexedDB structured clone rejects Proxy objects.
    const snapshot = snapshotFromBackup(this.plainRecord(pkg));
    snapshot.collections.activityEntries.push(
      this.buildActivityEntry("system", "backup", "imported", `Imported backup exported at ${pkg.exportedAt}`)
    );
    await this.store.replaceAll(snapshot);
    await this.loadAll();
  }

  async loadSampleData(): Promise<void> {
    const snapshot = createSampleSnapshot();
    snapshot.collections.activityEntries.push(
      this.buildActivityEntry("system", "sample", "imported", "Loaded sample data")
    );
    await this.store.replaceAll(snapshot);
    await this.loadAll();
  }

  async resetAllData(): Promise<void> {
    await this.store.clearAll();
    await this.loadAll();
  }

  recordCounts(): Record<string, number> {
    return Object.fromEntries(COLLECTION_NAMES.map((n) => [n, this.stateList(n).length]));
  }

  // --- attention snooze ---------------------------------------------------------
  async snoozeAttention(item: AttentionItem, until: string, reason?: string): Promise<void> {
    const snooze: AttentionSnooze = { id: snoozeKey(item), snoozedUntil: until, snoozeReason: reason };
    await this.putRecord("attentionSnoozes", snooze);
  }

  // --- toasts -------------------------------------------------------------------
  toast(message: string, kind: Toast["kind"] = "info", undo?: () => void): void {
    const t: Toast = { id: newId(), message, kind, undo };
    this.toasts.push(t);
    setTimeout(() => {
      const idx = this.toasts.findIndex((x) => x.id === t.id);
      if (idx >= 0) this.toasts.splice(idx, 1);
    }, 8000);
  }

  dismissToast(id: string): void {
    const idx = this.toasts.findIndex((x) => x.id === id);
    if (idx >= 0) this.toasts.splice(idx, 1);
  }
}

export const app = new AppStore();
