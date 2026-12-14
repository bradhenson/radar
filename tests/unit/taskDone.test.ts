import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyCollections, type DatabaseSnapshot } from "../../src/data/DataStore";
import { InMemoryDataStore } from "../../src/data/InMemoryDataStore";
import { DEFAULT_BOARD_COLUMN_SEEDS, DEFAULT_SETTINGS, type BoardColumnDefinition, type Task } from "../../src/domain/models";
import { AppStore } from "../../src/stores/app.svelte";

const NOW = "2026-08-01T12:00:00.000Z";
const TODAY = "2026-08-05";

function column(seed: (typeof DEFAULT_BOARD_COLUMN_SEEDS)[number]): BoardColumnDefinition {
  return { ...seed, createdAt: NOW, updatedAt: NOW };
}

function task(partial: Partial<Task> = {}): Task {
  return {
    id: "task-1",
    title: "Prepare decision brief",
    status: "waiting",
    boardColumnId: "complete",
    priority: "normal",
    waitingSince: NOW,
    performanceInputCreated: false,
    tags: [],
    boardOrder: 10,
    createdAt: NOW,
    updatedAt: NOW,
    isArchived: false,
    ...partial
  };
}

function snapshot(columns = DEFAULT_BOARD_COLUMN_SEEDS.map(column)): DatabaseSnapshot {
  const collections = emptyCollections();
  collections.boardColumns = columns;
  collections.tasks = [task()];
  return {
    collections,
    settings: { ...DEFAULT_SETTINGS },
    meta: { databaseId: "task-done-test", changesSinceBackup: 0 }
  };
}

async function boot(initial = snapshot()): Promise<{ app: AppStore; store: InMemoryDataStore }> {
  const store = new InMemoryDataStore();
  await store.initialize();
  await store.replaceAll(initial);
  const app = new AppStore();
  await app.initializeFrom(store);
  app.today = TODAY;
  return { app, store };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("scheduling a board task", () => {
  it("records a due date without changing the lane, and Undo preserves later edits", async () => {
    const { app, store } = await boot();
    await app.rescheduleTask(app.tasks[0]!, TODAY);
    const undo = app.toasts.at(-1)!.undo!;
    expect((await store.exportSnapshot()).collections.tasks[0]).toMatchObject({
      dueDate: TODAY, status: "waiting", boardColumnId: "complete", boardOrder: 10
    });
    expect(app.activityEntries.at(-1)?.summary).toContain("Rescheduled");
    await app.updateTask({ ...app.tasks[0]!, title: "Revised decision brief" });
    await undo();
    expect(app.tasks[0]!.dueDate).toBeUndefined();
    expect(app.tasks[0]!.title).toBe("Revised decision brief");
    expect(app.activityEntries.at(-1)?.summary).toContain("Removed due date");
  });

  it("does not overwrite a newer deadline or restore an archived task", async () => {
    const { app } = await boot();
    await app.rescheduleTask(app.tasks[0]!, TODAY);
    const first = app.toasts.at(-1)!.undo!;
    await app.rescheduleTask(app.tasks[0]!, "2026-08-06");
    const second = app.toasts.at(-1)!.undo!;
    await first();
    expect(app.tasks[0]!.dueDate).toBe("2026-08-06");
    await app.markTaskDone(app.tasks[0]!);
    await second();
    expect(app.tasks[0]).toMatchObject({ isArchived: true, dueDate: "2026-08-06" });
  });

  it("refuses invalid dates and dates before a task starts without writing activity", async () => {
    const initial = snapshot();
    initial.collections.tasks[0]!.startDate = TODAY;
    const { app } = await boot(initial);
    await app.rescheduleTask(app.tasks[0]!, "2026-08-04");
    await app.rescheduleTask(app.tasks[0]!, "2026-08-32");
    expect(app.tasks[0]!.dueDate).toBeUndefined();
    expect(app.activityEntries).toHaveLength(0);
    expect(app.meta.changesSinceBackup).toBe(0);
  });
});

describe("task Done workflow", () => {
  it("marks the task complete and archives it without moving its board column", async () => {
    const { app, store } = await boot();

    const updated = await app.markTaskDone(app.tasks[0]!);

    expect(updated).toMatchObject({
      status: "complete",
      completedDate: TODAY,
      waitingSince: undefined,
      boardColumnId: "complete",
      isArchived: true
    });
    expect(app.tasks[0]).toMatchObject(updated);
    expect((await store.exportSnapshot()).collections.tasks[0]).toMatchObject(updated);
    expect(app.activityEntries.at(-1)).toMatchObject({
      entityType: "tasks",
      entityId: "task-1",
      actionType: "completed",
      summary: "Marked \"Prepare decision brief\" done and archived it"
    });
    expect(app.meta.changesSinceBackup).toBe(1);
  });

  it("Undo restores the exact active state and original column", async () => {
    const { app } = await boot();
    await app.markTaskDone(app.tasks[0]!);

    const toast = app.toasts.at(-1);
    expect(toast?.message).toBe('Moved "Prepare decision brief" to Archive');
    expect(toast?.undo).toBeTypeOf("function");
    await toast!.undo!();

    expect(app.tasks[0]).toMatchObject({
      status: "waiting",
      waitingSince: NOW,
      boardColumnId: "complete",
      isArchived: false
    });
    expect(app.tasks[0]?.completedDate).toBeUndefined();
    expect(app.activityEntries.at(-1)?.actionType).toBe("reopened");
  });

  it("retires completion mappings from built-in and custom columns on load", async () => {
    const completeMapped: BoardColumnDefinition[] = [
      { ...column(DEFAULT_BOARD_COLUMN_SEEDS[3]!), mapsToStatus: "complete" },
      { id: "reviewed", label: "Reviewed", sortOrder: 50, mapsToStatus: "complete", createdAt: NOW, updatedAt: NOW }
    ];
    const { app, store } = await boot(snapshot(completeMapped));

    expect(app.boardColumns.find((item) => item.id === "complete")?.mapsToStatus).toBeUndefined();
    expect(app.boardColumns.find((item) => item.id === "reviewed")?.mapsToStatus).toBeUndefined();
    const persisted = (await store.exportSnapshot()).collections.boardColumns;
    expect(persisted.filter((item) => ["complete", "reviewed"].includes(item.id)).every((item) => item.mapsToStatus === undefined)).toBe(true);
  });
});
