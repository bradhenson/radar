// Exercise the redesigned daily workspace through the actual offline artifact.
// Optional RADAR_SCREENSHOTS directory captures the main workflows in both themes.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(15_000);
  const errors = [];
  const network = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("request", (r) => { if (!r.url().startsWith("file:")) network.push(r.url()); });
  await page.goto(`${pathToFileURL(resolve("dist/radar.html")).href}#/settings`);
  await page.getByRole("button", { name: "Load sample data", exact: true }).click();
  const seed = page.getByRole("dialog", { name: "Load sample data", exact: true });
  await seed.getByRole("button", { name: "Load sample data", exact: true }).click();
  await seed.waitFor({ state: "hidden" });

  async function go(name, heading = name) {
    const link = page.getByRole("link", { name, exact: true }).first();
    if (!(await link.isVisible())) await page.getByRole("button", { name: /More/ }).click();
    // Compact overflow destinations have the menuitem role.
    if (await link.isVisible()) await link.click();
    else await page.getByRole("menuitem", { name, exact: true }).click();
    await page.getByRole("heading", { name: heading, exact: true }).waitFor();
  }
  async function settled() {
    await page.evaluate(() => new Promise((resolveFrame) => requestAnimationFrame(() => requestAnimationFrame(resolveFrame))));
  }

  await go("Tasks", "Tasks");
  const person = page.getByRole("group", { name: "Filter by assignee" }).getByRole("button").first();
  const assignee = await person.getAttribute("title");
  const cardCount = await page.locator(".task-card").count();
  await person.press("Enter");
  const filtered = await page.locator(".task-card").count();
  assert.ok(filtered > 0 && filtered < cardCount);
  assert.equal(await page.locator(".task-card .assignee").count(), filtered);
  assert.ok((await page.locator(".task-card .assignee span:last-child").allTextContents()).every(name => name === assignee));
  await person.press("Space");
  assert.equal(await page.locator(".task-card").count(), cardCount);
  await page.getByRole("button", { name: "Show all employees in filters" }).click();
  assert.ok(await page.getByRole("combobox", { name: "Filter by employee" }).evaluate(el => el === document.activeElement));
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Search" });
  await palette.getByRole("option", { name: /Quick add task/ }).waitFor();
  await page.keyboard.press("Enter");
  await page.getByRole("dialog", { name: "Quick add task" }).waitFor();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+k");
  await palette.getByRole("combobox").fill("reports");
  await palette.getByRole("option", { name: /Reports.*Go to page/ }).waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".bucket-inbox .card-open").last().click();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await settled();
  assert.ok(await page.locator(".bucket-inbox .cards").evaluate(el => el.scrollTop > 0), "Preserve lane position on return");
  // The default lanes now fit down to 1024px. Exercise scroll restoration below that.
  await page.setViewportSize({ width: 940, height: 900 });
  await page.locator(".column:last-child .card-open").first().click();
  await page.getByRole("heading", { name: "Task", exact: true }).waitFor();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("heading", { name: "Tasks", exact: true }).waitFor();
  await settled();
  assert.ok(await page.locator(".columns").evaluate((el) => el.scrollLeft > 0), "Opening a card must preserve horizontal board position");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "Compact cards", exact: true }).click();
  assert.equal(await page.locator(".card-preview, .card-checklist").count(), 0);
  await page.getByRole("searchbox", { name: "Search tasks" }).fill("telework");
  await page.locator(".card-open").first().click();
  await page.getByRole("heading", { name: "Task", exact: true }).waitFor();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("heading", { name: "Tasks", exact: true }).waitFor();
  assert.equal(await page.getByRole("searchbox", { name: "Search tasks" }).inputValue(), "telework");
  assert.equal(await page.getByRole("button", { name: "✓ Compact cards", exact: true }).getAttribute("aria-pressed"), "true");
  await page.getByRole("group", { name: "Task view" }).getByRole("button", { name: "List", exact: true }).click();
  await page.getByRole("group", { name: "Task view" }).getByRole("button", { name: "List", pressed: true }).waitFor();
  await go("Travel");
  await go("Tasks", "Tasks");
  await page.getByRole("group", { name: "Task view" }).getByRole("button", { name: "List", pressed: true }).waitFor();
  assert.equal(await page.getByRole("searchbox", { name: "Search tasks" }).inputValue(), "telework");
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();
  await page.getByRole("group", { name: "Task view" }).getByRole("button", { name: "Board", exact: true }).click();
  await page.getByRole("button", { name: "✓ Compact cards", exact: true }).click();

  // Plan one card without changing its lane. Use the rendered calendar dates
  // so the check also works at month and year boundaries.
  if (await page.locator(".toast .close").count()) await page.locator(".toast .close").first().click();
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await page.getByRole("link", { name: "Tasks", exact: true }).waitFor();
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  const planner = page.getByRole("complementary", { name: "Week planner" });
  const card = page.locator(".bucket-inbox .task-card").first();
  const cardName = await card.locator(".card-title").textContent();
  const date = card.locator(".set-date");
  const initial = await date.getAttribute("title");
  await date.press("Enter");
  await planner.waitFor();
  const days = planner.locator(".day");
  assert.equal(await days.count(), 7);
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Undo", exact: true }).last().waitFor();
  assert.equal((await date.innerText()).trim(), "Today");
  await page.getByRole("button", { name: "Undo", exact: true }).last().click();
  await page.waitForFunction((before) => document.querySelector(".bucket-inbox .set-date")?.title === before, initial);
  await card.dragTo(days.first());
  await page.getByRole("button", { name: "Undo", exact: true }).last().waitFor();
  assert.equal((await date.innerText()).trim(), "Today");
  assert.equal(await card.locator(".card-title").textContent(), cardName);
  await planner.getByRole("button", { name: "Next seven days" }).click();
  await planner.getByRole("button", { name: "Today", exact: true }).click();
  await planner.getByRole("button", { name: "Open month calendar" }).click();
  await page.locator(".day.today .task-chip").filter({ hasText: cardName }).waitFor();
  await go("Today");
  await page.getByRole("button", { name: "Next 14 days" }).click();
  await page.locator(".agenda-row").filter({ hasText: cardName }).waitFor();
  await page.getByRole("button", { name: "Attention", exact: true }).click();
  await page.getByRole("button", { name: "Show on board · " + cardName }).click();
  await settled();
  assert.equal(await page.locator(".card-open:focus .card-title").textContent(), cardName);
  await planner.getByRole("button", { name: "Close planner" }).click();
  await go("Projects");
  const project = page.locator(".portfolio article").first();
  const projectId = (await project.getAttribute("id")).slice("project-".length);
  await project.getByRole("button", { name: "Open board" }).click();
  await page.locator(".project-link").first().waitFor();
  await page.getByRole("button", { name: "New Task", exact: true }).click();
  assert.equal(await page.locator("#td-proj").inputValue(), projectId);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.locator(".project-link").first().click();
  await page.locator(".portfolio article.expanded .detail-link").first().waitFor();
  await go("Employees");
  await page.locator(".employee-board").filter({ hasText: "1 open" }).first().click();
  await page.locator(".task-card .assignee").first().waitFor();
  const who = (await page.locator(".task-card .assignee span:last-child").first().innerText()).trim();
  await page.getByRole("button", { name: "New Task", exact: true }).click();
  assert.equal(await page.locator("#td-emp option:checked").innerText(), who);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();
  await page.reload();
  await page.getByRole("heading", { name: "Tasks", exact: true }).waitFor();
  assert.equal((await date.innerText()).trim(), "Today");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(".sidenav .backup-chip").click()
  ]);
  assert.match(download.suggestedFilename(), /^RADAR_Backup_.*\.json$/);
  assert.equal(await download.failure(), null);

  for (const [name, heading, action] of [
    ["Telework", "Telework", "+ Add Request"],
    ["Travel", "Travel", "+ Add Travel"],
    ["Leave", "Leave and Availability", "+ Add Leave"]
  ]) {
    await go(name, heading);
    const records = page.locator(`tr[id^="${name.toLowerCase()}-row-"]`);
    const before = await records.count();
    assert.ok(before > 0, `${name} sample records should be visible`);
    const search = page.getByRole("searchbox", { name: `Search ${name.toLowerCase()}` });
    await search.fill("no-such-record-workspace-test");
    await settled();
    assert.equal(await records.count(), 0, `${name} search should narrow the list`);
    await page.getByRole("button", { name: "Clear filters", exact: true }).click();
    await records.first().waitFor();
    assert.equal(await records.count(), before);
    const views = page.getByRole("group", { name: `${name} view`, exact: true });
    await views.getByRole("button", { name: "Calendar", exact: true }).click();
    await page.getByRole("region", { name: name === "Telework" ? "Situational telework calendar" : `${name} calendar`, exact: true }).waitFor();
    assert.equal(await views.getByRole("button", { name: "Calendar", exact: true }).getAttribute("aria-pressed"), "true");
    await views.getByRole("button", { name: "List", exact: true }).click();
    await page.getByRole("button", { name: action, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
  }

  // Check the actual paint after a live theme change, including the sidebar
  // surface. A fixed accent on the menu would survive a data-palette check.
  await go("Settings");
  const colors = page.getByRole("group", { name: "Color theme" });
  const menus = new Set();
  for (const name of ["Ocean", "Forest", "Sunset", "Graphite", "Violet", "Default"]) {
    await colors.getByRole("button", { name, exact: true }).click();
    await colors.getByRole("button", { name, exact: true, pressed: true }).waitFor();
    await settled();
    const expected = await colors.locator(".selected .palette-dot").evaluate(el => getComputedStyle(el).backgroundColor);
    const nav = page.locator(".sidenav");
    await nav.evaluate(el => Promise.allSettled(el.getAnimations({ subtree: true }).map(a => a.finished)));
    menus.add(await nav.evaluate(el => getComputedStyle(el).backgroundColor));
    assert.equal(await nav.locator("a.active").evaluate(el => getComputedStyle(el).color), expected, name);
    assert.equal(await page.locator(".brand-icon").evaluate(el => getComputedStyle(el).color), expected, name);
    if (name === "Violet") {
      await go("Tasks");
      assert.equal(await page.locator(".board-new-task").evaluate(el => getComputedStyle(el).backgroundColor), expected);
      await go("Settings");
    }
  }
  assert.equal(menus.size, 6, "Navigation should pick up each palette");

  // A desktop and a narrow layout must contain overflow in the board/tables.
  for (const width of [1366, 1280, 1024, 700, 390]) {
    await page.setViewportSize({ width, height: width > 700 ? 768 : 900 });
    await page.locator(width <= 700 ? ".compactnav" : ".sidenav").waitFor();
    for (const [name, title] of [["Tasks", "Tasks"], ["Telework", "Telework"], ["Travel", "Travel"], ["Leave", "Leave and Availability"]]) {
      await go(name, title);
      await settled();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name} spills out of viewport at ${width}px`);
      if (name === "Tasks") {
        if (width >= 1024) {
          assert.ok(await page.locator(".columns").evaluate(el => el.scrollWidth <= el.clientWidth + 1), `Four lanes must fit at ${width}px`);
          assert.ok(await page.locator(".bucket-label").evaluateAll(els => els.every(el => el.scrollWidth <= el.clientWidth + 1)), `Lane title clipped at ${width}px`);
          assert.ok(await page.locator(".board-page .workspace-header").evaluate(el => el.clientHeight < 50), `Tall header at ${width}px`);
          assert.ok(await page.locator(".bucket-inbox .cards").evaluate(el => el.clientHeight >= 540), `Too little room for cards at ${width}px`);
          assert.ok(await page.locator(".board-toolbar").evaluate(el => el.clientHeight < 50), `Toolbar wraps at ${width}px`);
        }
        await page.locator(".task-card .card-open").first().click();
        const editor = page.locator(".form-page");
        await editor.waitFor();
        assert.ok(await editor.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `Task editor spills at ${width}px`);
        await page.getByRole("button", { name: "Close", exact: true }).click();
      }
    }
  }

  if (process.env.RADAR_SCREENSHOTS) {
    mkdirSync(process.env.RADAR_SCREENSHOTS, { recursive: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.locator(".sidenav").waitFor();
    for (const theme of ["dark", "light"]) {
      await go("Settings");
      await page.locator("#set-theme").selectOption(theme);
      for (const [name, title] of [["Tasks", "Tasks"], ["Today", "Today"], ["Projects", "Projects"], ["Employees", "Employees"], ["Telework", "Telework"], ["Travel", "Travel"], ["Leave", "Leave and Availability"]]) {
        await go(name, title);
        for (const close of await page.locator(".toast .close").all()) await close.click();
        await page.mouse.move(0, 0);
        await settled();
        // The previous editor check may have left a lane scrolled to its
        // last card. Compare both themes from the same starting position.
        if (name === "Tasks") {
          await page.locator(".columns, .cards").evaluateAll(lanes => lanes.forEach(lane => lane.scrollTo(0, 0)));
        }
        await page.locator(".sidenav").evaluate(nav => Promise.allSettled(nav.getAnimations({ subtree: true }).map(a => a.finished)));
        await page.screenshot({ path: join(process.env.RADAR_SCREENSHOTS, `${name.toLowerCase()}-${theme}.png`) });
        if (name === "Tasks") {
          await page.getByRole("button", { name: "Plan week" }).click();
          await page.mouse.move(0, 0);
          await settled();
          await page.screenshot({ path: join(process.env.RADAR_SCREENSHOTS, `planner-${theme}.png`) });
          await planner.getByRole("button", { name: "Close planner" }).click();
          await page.locator(".task-card:has(.card-checklist) .card-open").first().click();
          await page.locator("#td-title").waitFor();
          await page.mouse.move(0, 0);
          await settled();
          await page.screenshot({ path: join(process.env.RADAR_SCREENSHOTS, `editor-${theme}.png`) });
          await page.getByRole("button", { name: "Close", exact: true }).click();
        }
      }
    }
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(network, []);
  console.log("smoke-workspace: OK (assignees, editor, board context, planner, Undo, project and employee links, backup, availability, calendars, dialogs, responsive layouts, no errors or network).");
} finally {
  await browser.close();
}
