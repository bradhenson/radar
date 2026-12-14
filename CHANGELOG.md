# Changelog

## Unreleased

### A new look for RADAR

- Tasks uses a short header at every window size. Laptop layouts tighten spacing above the cards and fit the four default lanes at 1024 pixels wide. The illustration appears only on Today and Projects in larger windows with comfortable spacing.
- The sidebar follows the workspace's light or dark surfaces. The selected color theme updates the menu, logo and primary buttons together. Blue is the default again.
- The board uses open lanes with colored headings. Select a person's initials above the lanes to filter their tasks on wide screens. The same initials and colors appear in Employees. Project labels keep their colors in the portfolio.
- The task editor shows the description, checklist and notes beside assignment and scheduling fields on wide screens. Narrow windows stack them in a single column.

### Plan the week from the task board

- **Tasks** now has a **Plan week** panel. Drag a card onto a day, or activate its date and choose a day with the keyboard. The planner shows the assignee's leave, travel and situational telework alongside team commitments. Changing a deadline keeps the card in its lane. Undo is available on the board and calendar.
- Open a card's project or assignee directly. The board remembers horizontal and lane scroll positions when you return from the editor. **Filters** reveals the employee, competency, project and priority controls. New Task carries those selections into the editor for active employees and projects.
- **Today** shares the planner, links attention items to the matching card or record, and offers a full 14-day agenda. Severity and reason filters survive a trip into an editor.
- **Projects** adds a searchable portfolio with open counts, next deadlines, progress, leads and related meetings. List view is still available. Open a filtered board from a project, the employee directory or a profile.
- The refreshed light and dark themes include collapsible navigation, separate local save and backup indicators, and quick actions in **Ctrl+K**. Existing appearance choices, data and backup formats are preserved.

### Leave groups, award stages, nominations from inputs, meeting action items, project progress, and trip purpose

- **Leave list grouped.** Leave is grouped the way Travel is: Awaiting approval, Out now, Upcoming, then Past and Cancelled when past leave is shown. Status moved next to the name, with Approve under a requested status, so it stays in view in a narrow window. The Leave calendar shows how many people are out on each day ("2 out"), counting each person once.
- **Award stage tracker.** Each award has a tracker like Travel's: Idea, Input, Draft, Review, Submit. The next stage can be clicked, or reached with Tab and Enter, to move the award forward, with Undo, replacing the Move to button. The current stage turns red once the nomination is past due, and submitted or decided awards show every stage done.
- **Performance inputs in a nomination.** The award dialog lists the nominee's performance inputs (within the accomplishment period when the award has one, with a switch to show the rest). Ticking inputs links them to the award. "Add selected to citation draft" adds one line per input, with its result, to the end of a new Citation draft field. Text already in the draft is never replaced.
- **Meeting action items become tasks.** When a meeting's action items hold more than one item, "Create tasks from N action items" opens a preview with one row per item: the title (editable), an owner (attendees listed first, or no owner), an optional due date, and a box to leave it out. Create makes all of them at once, linked to the meeting's project, and one Undo removes them all. A single action item keeps the existing Create follow-up task button. Two sample meetings now have several action items.
- **Project progress.** Each project row shows a progress bar with "7 of 12 done" and the next due date beside the Open and Overdue counts. Completed tasks still count after Done archives them; cancelled tasks do not.
- **Trip purpose and project.** A trip can record its purpose and the project it supports, both optional. They show in the expanded trip and are searchable. Deleting a project keeps its trips and unlinks them, and the confirmation says how many. Backups carry both fields and check that a trip's project exists.

### Employee Overview, for 1:1 prep

- **Employee pages open on Overview.** A new first tab shows what is current for the person: open tasks (overdue first, up to five, each opening the task), time away in the leave lookahead window (leave, situational telework, and travel, marked Now or Pending), training that needs action, nominations still being worked, and the last performance input, marked "Due for one" once it is older than the performance input reminder.
- **Since last check-in.** Below that is everything since the last check-in: tasks completed and added, performance inputs, meetings they attended, and notes, plus the summary of the last check-in when it asked for a follow-up. Record Check-in sits beside it, so you can prepare for and record the conversation in one place. The starting point is the later of the last recorded check-in and the last check-in date on the employee record. Records dated in the future are not counted.
- **Profile hides empty fields.** The Profile tab lists only the fields that hold something, and a single line ("20 fields are not filled in and hidden here. Edit profile") replaces the rows of dashes. Sections with nothing in them are left out. Editing is unchanged.

### Look and feel: density, lighter type, short date ranges, and a Settings sidebar

- **Density.** Settings → Appearance has a Density choice. Comfortable is the layout you have now. Compact tightens table rows, cards, board cards, toolbars, headers, tabs, and controls throughout, so a table row is about 20% shorter and more fits on screen. The board's own Compact cards button still separately hides card previews. Density is a setting, so it travels with backups.
- **Lighter type.** Buttons, field labels, and table headers use a medium weight instead of semibold, and board card titles are lighter. Names in the first column of a table, page and section headings, the main button on a page, and status badges keep their weight, so each row has one thing that stands out. On the board, text at semibold or heavier fell from about 70% to about 27%.
- **Short date ranges.** Where a start and end date are written together, they are shortened: "Nov 21–23, 2026" or "Nov 28 – Dec 2, 2026" instead of the two dates in full. This covers the Employees list's upcoming leave and travel, telework ranges on an employee page, calendar tooltips and day details, attention items, and evaluation cycle names. Pages with separate Start and End columns are unchanged.
- **Settings sidebar.** In a window at least 1100px wide, the list of Settings sections sits in a sidebar beside the cards and stays in view while you scroll. The section you are reading is highlighted (with a bar and background, not color alone), and choosing one scrolls to it and moves keyboard focus to its heading. Narrower windows keep the row of section links at the top. The Competencies, Board columns, Evaluation cycles, and Performance elements tables now scroll sideways on their own when the window is too narrow for them, instead of widening the page.

### Tasks board: project or competency work, tags, and time in a column

- **Project or competency work.** The project filter on the Tasks page has two more choices: Any project (every task linked to a project) and No project (competency work, everything else). They work with the other filters, on both the board and the list, and saved views remember them. A view saved with the brief All · Project · Competency switch that came before this opens with the matching choice.
- **Tags on cards.** A card shows up to three of its tags, with "+2" and the rest on hover when there are more.
- **Time in a column.** A card that has sat in the same column for the stale-task threshold (Settings → Attention rule thresholds, 30 days by default) shows "In column 34d". Cards in a Done column never show it. RADAR starts recording this now, so existing cards show nothing until they next move; it never estimates an age it did not record. Undoing a move restores the earlier time.
- The page is titled **Tasks**, matching the navigation, for the Board, List, and Recurring views alike.

### Saved views, bulk actions, calendar file export, and faster entry

- **Saved views (Tasks).** When the Tasks page has a search or filters set, Save view keeps that combination under a name. A Saved views menu then appears beside the filters; picking a view applies it, and the menu shows a view as selected only while the filters still match it. Delete view removes the saved filters and never changes a task. Views are part of your settings, so they travel with backups. If a view names a person, competency, or project that no longer exists, that part is dropped and the rest still applies.
- **Bulk actions (Task List).** Each row in the Task List has a checkbox, with one in the header to select everything shown. With tasks selected, a bar offers Move to a column, Assign to, Priority, Set or Clear due date, and Done. A move follows the same Open and Waiting rules as moving one card, and Done archives the tasks as the Done button does. The whole change is saved together, each task gets its own activity entry, and one Undo puts every task back as it was. Tasks the change would not alter are left alone, and a task filtered out of view drops out of the selection. Bulk Done does not ask about a performance input for each task.
- **Calendar file export.** Calendar has an Export calendar file button that saves an .ics file Outlook and other calendars can import. It exports what the calendar is showing (the layers switched on and the employee filter) for a date range that starts as the month on screen and the two after it. Every entry is an all-day event that does not mark you busy. The file is a one-time copy and does not update itself, though importing a newer one updates the same events. It contains names and dates, and the dialog says so.
- **Paste training completions.** An open training roster has a Paste completions button. Paste one person per line, copied from a spreadsheet or report, with or without a date; names can be "First Last" or "Last, First". A preview shows which lines will be recorded and why any are skipped (no such employee, a name two people share, a date in the future, someone the requirement does not apply to, a repeated line) before anything is saved. A name has to match exactly; a near miss is reported, not guessed. Recording them offers Undo.
- **Telework for several people.** A new situational request can be entered for several people at once with "Add for several people", for a closure day or a command-approved day. It creates one request per person, and Undo removes them all.
- **Telework count while entering.** The request form now says what the request would do to that person's pay period count before you save it, for example "3 of 2 telework days, 1 over the allowance", or that the chosen status does not count.

### Automatic backups, evaluation cycles, and reports

- **Automatic backups (desktop app).** RADAR now saves a backup by itself: when it opens, and about every half hour while records are changing. Each one is the same file Export backup writes, so Import backup restores it. There is one file per day (a later save the same day replaces it) and the newest 14 days are kept; both the on/off switch and the number of days are under Settings → Backup. The files go in a `backups` folder beside the database unless you choose another with Change folder, and Back up now saves one on demand. An automatic backup counts as a backup, so the sidebar's backup reminder resets when one is saved. An empty database is not backed up. If a save fails, Settings shows why and the reminder stays on. The default folder is on the same drive as the database, so it covers a damaged database or a mistake but not a lost computer; pick a network or synced folder for that. The browser build cannot write to a folder and is unchanged.
- **Evaluation cycles.** Settings has a new Performance card for evaluation cycles (a name, start and end dates, and an optional mid-year date) and for performance elements, which until now could only arrive through sample data. A performance input belongs to the cycle its date falls in, so nothing has to be assigned and inputs recorded earlier are placed correctly. Cycles cannot overlap. The Performance page gains a cycle filter that applies to All Inputs, By Employee, and Coverage. Elements can be added, renamed, deactivated, or deleted; deleting a cycle or an element never deletes performance inputs.
- **Performance write-up.** A Write-up button on each person in By Employee and Coverage opens their inputs for the selected cycle, grouped by performance element and in date order, with context, action, and result for each and a note of any still missing a result.
- **Reports.** A new Reports page (under System) has five reports, each of which can be printed, copied or exported as text, and, where it is a table, exported as CSV: Availability by week (who is on leave, on travel, or teleworking for the next 2 to 12 weeks), Telework by pay period (each person's approved, pending, and command-approved days against the allowance, for the current pay period or two either side), Training compliance (completion by requirement and every overdue record), Workload by employee (open, overdue, due-soon, and waiting tasks, with last performance input and check-in), and the Performance write-up. Workload is listed by name and is not a ranking.
- **Printing.** Printed pages now use dark text on white whatever theme is on screen, and leave out the navigation, toolbars, and notifications.

### Recurring tasks, and board cards started from other records

- **Recurring tasks.** The Tasks page has a third view, Recurring, beside Board and List. Add a schedule there for work that comes back (timecards each pay period, a weekly status report, a monthly review) and RADAR puts the card on the board for you. Choose Every weekday, Weekly, Every pay period (2 weeks), Monthly, Quarterly, Yearly, or Custom (every N days, weeks, or months), a first due date, and how many days before the due date the card should appear. The form shows the schedule in words and the first three due dates before you save. Each schedule can also carry a description, priority, employee, and project, which are copied onto every card it creates.
- Cards are created when RADAR opens, when the date rolls over while it is open, and when a schedule is saved. They land at the bottom of the first board column with a small "Repeats" mark, and from then on they are ordinary tasks: finish, move, edit, or delete them like any other. Deleting a card does not bring it back, and the same occurrence is never created twice.
- A schedule looks forward. A first due date in the past sets the rhythm without creating a card that is already overdue. If RADAR has not been opened for a while, only the most recent missed occurrence is created, not one card for every week away.
- Each schedule can be paused and resumed from its row; resuming picks up from today. Deleting a schedule asks first and keeps the cards it already created. The Recurring view lists each schedule's next due date and how many of its cards are still open.
- Recurring tasks are stored in a new collection, so the backup format moves to version 7. Older backups import as before, with no recurring tasks; the desktop database and the browser database add the new table when they are next opened. The sample data includes three schedules.
- **Add task** buttons start a board card from other records. On Travel, an expanded trip offers a card for its open paperwork (due the day travel starts) or its voucher (due on the voucher date), assigned to the traveler. On Training, an open roster offers a card naming the requirement and how many people are overdue. On Awards, the edit dialog offers a card for the nomination, due on the nomination date. Each opens the new-task editor filled in, so nothing is created until you choose Create task.

### Fixed

- **Telework:** the Approve and Deny buttons on a pending request now sit under its Pending badge instead of in a column of their own at the far right. In a window narrower than about 1150px that column was pushed out of view, so you had to scroll the table sideways to decide a request. They now stay in view at any width, and the request table no longer needs to scroll at all down to about 1100px.
- Deleting an employee or a project now unlinks it from recurring task schedules, the same way it unlinks tasks. The schedule keeps running, unassigned or without a project, and the delete confirmation counts how many schedules will be unlinked. Before, the schedule kept pointing at the deleted record. Cards it created were already made without the link, but the schedule itself still named someone who no longer existed.
- A new task opened already filled in (from a meeting note's follow-up button, and now from Travel, Training, and Awards) was not created if you chose Create task without changing anything; the editor closed as though it had saved. Create task now always creates the task.

### Decisions from the list, and counts in the sidebar

- **Sidebar counts.** A number now sits beside any page that has something waiting on you, so it shows from whichever page is open: overdue tasks on Tasks, overdue training records on Training, leave requests awaiting approval on Leave, telework requests awaiting your decision (and expired agreements) on Telework, trips with a late step or paperwork still open on Travel, and overdue nominations on Awards. A neutral count is an open decision; a red one is already late. Hovering the page name says what the number means, and screen readers hear the same words. A page with nothing waiting shows no number. In a narrow window the counts roll up onto the More button.
- **Telework:** pending situational requests have Approve and Deny buttons on their row, so a routine decision no longer needs the edit form. The pay period count updates at once.
- **Leave:** a requested absence has an Approve button on its row.
- **Travel:** an open step in the IPT → DTS → Trip → Voucher tracker can be clicked (or focused and activated with Enter) to move it forward: IPT pending to concurred, DTS not started to created to approved, and a voucher to submitted once the traveler is back. Steps you can click have a dotted underline. The Trip step follows the dates and is not clickable.
- **Awards:** a nomination still being worked has a "Move to …" button for its next stage (Idea, Gathering input, Drafting, Ready for review, Submitted). Moving to Submitted records today as the submitted date. Decisions after that (Approved, Not selected) stay in the edit form.
- Every one of these row actions writes an activity entry and shows an Undo toast that restores the record as it was.
- **Quieter normal states.** "Current" in the Employees training column, "Approved" on Leave, and "Yes" under Meeting action items are now plain text instead of colored badges, so the rows that differ stand out. Task cards no longer say "Unassigned"; a card with no name on it is unassigned.

### Fixed

- Today: in a mid-width window the Item column was squeezed to one word per line and ran under the Severity column. The fixed columns now narrow with the window, and the table scrolls sideways inside its own area before the Item column gets too tight.

### Compact page headers and filters

- Training opens directly onto the requirements table, without its extra heading and instruction lines; the matrix keeps its status details on each cell. Travel, Leave, Telework, and Performance place their view toggles beside their titles like the Board.
- The Board/List toggle sits beside the task title with reserved title width, so switching views does not shift the pills. Both toggle choices use text only. Tinted quick-filter pills now show the same hover border as neutral ones.
- Page titles, quick filters, and actions share a compact header that wraps at narrower widths. Repeated section labels and descriptive subtitle lines are removed.
- Interactive quick filters on Today, Board, Employees, and Travel use the same count pills and selected check mark. Today severity and Calendar layer filters use the same pill treatment. Meeting and employee profile totals appear as compact inline metrics.

### At-a-glance visual cues

- **Telework:** the Pay period use column shows a row of dots before the "3 of 2" count: filled for approved days, a ring for pending days, a dashed ring for days still unused, and a diamond for any day past the limit. A key sits above the table.
- **Training:** each requirement's Progress shows a bar under the "27/40 complete" text, green for completed and red-striped for overdue.
- **Performance → Coverage:** a new "Last 6 months" column shows one small bar per month, taller when more inputs were recorded, and flat when none were, so a gap before an evaluation stands out. Hovering a bar gives the month and count.
- **Travel:** the separate IPT and DTS authorization columns are replaced by a Progress tracker, IPT → DTS → Trip → Voucher. Each step shows a check when done, a dot when in progress, an exclamation mark when it needs attention (paperwork still open after departure, or a voucher past due), and a dash when not required. Hovering a step explains it, and the expanded row still lists IPT concurrence and DTS authorization in words.
- **Employees:** a small Leave, Travel, or Telework label appears beside a person's name when they are out or teleworking today.
- Every cue keeps its text alongside, uses shape as well as color, and is described for screen readers.

### Telework: Command Approved status

- Situational telework requests have a new status, **Command Approved**, in the Status dropdown beside Approved. Use it for telework the command directs or approves (a weather or facility closure, for example). The request is still listed, exported, and shown on the calendars, but its days do not count toward the per-pay-period limit; the Pay period use column reads "Not counted" for it. Backups carry and validate the new status, and the sample data includes one such request.

### Consistent page layout

- Every page now opens the same way: a small section label (Work, People, or System, matching the sidebar), the page title, one sentence on what the page is for, and its buttons on the right with the main action last and in blue. Today, Calendar, Projects, Meeting Notes, Notes, Employees, Performance, Training, Awards, Activity, Archive, Settings, and each employee's page join Tasks, Leave, Telework, and Travel, which already worked this way.
- Search boxes and filters sit together in one panel under the header, with the count of what is showing and any Export button at its right-hand end. Search boxes, "Show inactive"-style checkboxes, and Clear filters links look and behave the same on every page.
- Statuses read as words rather than stored codes ("On hold", "Ready", "Active" instead of "on_hold", "ready", "active"), and project, performance-input, and award statuses are shown as colored labels that also carry the status in text.
- Today groups its severity filter and a row of shortcuts (new task, performance input, training, leave, telework, meeting notes) into one panel instead of a wall of buttons. Quick Add and Quick Note sit in the header.
- Settings has a "Jump to" row at the top that scrolls straight to Backup, Reminders, Telework, Appearance, and the other sections.
- Archive shows a small note under each empty section instead of one large placeholder followed by plain text.
- Collapsible groups on Today and Activity use the same arrow as expandable table rows. Summary tiles that filter a list show a check mark when selected, on every page.
- Dialog footers share one layout: Delete on the left, then Cancel and Save on the right.

### Workspace design preview

- Changed the preview’s default accent to blue in light and dark mode, including buttons, navigation highlights, focus indicators, and avatars.

- Refined the shared light/dark surfaces, typography, controls, tables, and navigation. The original Work, People, and System navigation order is preserved; existing accent palettes and glass appearances remain available.
- Introduced consistent headers and action placement on the four daily pages, with searchable availability lists, clear filter reset actions, and tables that scroll within their content area.
- Added a compact task-card option and retained the Board/List selection, filters, sort, card density, and horizontal board position when returning from another page or task editor during the same session. Existing task editing, status changes, and storage formats are preserved.


### Added

- Awards opens with a filter row: search across title, employee, award type, and supporting notes, plus dropdowns for employee, status, and award type. The type dropdown appears only once some record carries a type, and lists the types actually in use. A Clear button shows while anything is filtering, the header counts what is on screen, and Add Award has moved up into the page header beside it. An empty result says which it is — nothing recorded yet, or nothing matching the current filters.

- Activity is now grouped by when things happened: Today, Yesterday, Earlier this week, Last week, then one section per calendar month, each with a count and a heading you can collapse. Only the newest group is open when the page loads; searching or filtering opens them all, since the point of a filter is to see every match. Each group reveals 100 entries at a time, so one busy day no longer buries the months behind it. The filter row gains From and To date fields (each bounding the other) and a Clear button.

### Changed

- The employee overview has an "On travel now" summary card beside "On leave now", counting employees whose travel is under way today and filtering the table to them when selected.

- Note cards carry a Delete button beside Archive. Archive remains the softer option and still offers Undo; Delete asks for confirmation first and is permanent, and deleting the note currently open in the composer clears the composer rather than leaving it editing a record that no longer exists.

### Fixed

- Deleting default board columns (such as Complete) now persists across application restarts. Default columns are only seeded on initial database creation, preserving any column removals made by the user.

- Clicking anywhere on a note card on the Notes page opens that note in the composer for editing. The Edit button stays where it was, as the sign that a card can be edited and as the keyboard path; clicking a link inside a note, the Archive button, or a stretch of text you selected to copy all still do what they say instead.

- Workbench notes are called general notes in the places that name them: the Activity log's record-type filter and the warnings shown before deleting a project or an employee.

- Meeting notes are easier to keep in hand as they pile up. The list opens on a date window — Last 90 days by default, with Last 30 days, Last 12 months, This year, All dates, and a custom From/To range — and the header says how much is hidden ("14 of 132 shown"). Rolling windows never hide a meeting dated in the future, and opening a note from search or the Today page still switches to All dates so the note is always reachable. Each row now carries Archive and Delete buttons, so neither action needs the row expanded; archiving offers Undo, and deleting still asks first. The meeting note editor gained an Archive button beside Delete, which keeps any edits made in that session before moving the note to the Archive page.

- Done now finishes a task in one step: from either a board card, the sortable list, or task details, it records the completion date and moves the task directly to Archive, with Undo restoring its exact prior status and column. Complete remains one of the default board columns, but it is now an ordinary organizational lane; moving a card there no longer changes task status, and older Complete status mappings are retired when a database opens. Complete also remains a selectable status in task details, for anyone who wants it purely as a label: choosing it stamps the completion date and drops the task out of attention and workload counts, but leaves the task on the board in whatever column it is in — Done is still the button that archives. Restoring a finished task from Archive reopens it in the column where it was completed. The obsolete Active only board filter, completed-card visibility setting, and Today-page Recently completed holding area are removed because finished tasks no longer linger on active surfaces. Employee-linked tasks still offer the same optional performance-input capture after Done.

- The New note dialog no longer carries the "Use the toolbar for headings or lists when useful" hint under its editor. The toolbar is visible above the box and says what it does.

- Glass is now the Look RADAR opens with. New databases start there, and an existing one still on Standard — the previous default, so a setting nobody chose — moves across once. Any database already set to Glass or Glass+ is untouched, and Standard can be picked again in Settings → Appearance; that choice is a deliberate one and is never revisited. Reduced-transparency and high-contrast system settings still fall back to solid panels as before.

- The rich-text editor now also covers project descriptions, award supporting notes, and check-in summaries, with the same formatting, toolbar, and keyboard access as everywhere else. A project description keeps its paragraphs and lists in the expanded project row, which previously ran the whole thing together as a single block. Text already in these three fields converts once and exactly as typed: they have always been plain boxes, so a line beginning "- " or "#" stays those characters instead of silently becoming a list or a heading. The conversion is offered on the same backup-first prompt as the earlier one, and backups exported before this change convert on import (backup format version 6).

- Every rich-text field in RADAR now uses a maintained editing engine (Tiptap) instead of RADAR's own contenteditable code: notes, quick notes, task descriptions and task notes, meeting discussion notes and action items, performance context/action/result, and employee notes. Typing, selection, undo/redo, and input-method composition are handled by the editor rather than by hand-written repair logic. Formatting is unchanged apart from checklists: headings, bold, italic, underline, bulleted lists, and numbered lists all behave as before, and the toolbar keeps its keyboard access (Alt+F10, arrow keys, Escape back to the text). Checkboxes are no longer part of rich text anywhere — a task's dedicated checklist is unaffected. Existing content is read and converted automatically, and any checklist inside older text becomes a bulleted list whose items keep a ✓ or ○ marker, so no item and no completion state is lost. Search, CSV export, and task-to-performance imports read the converted text, and the optional MCP server now writes the same format. The single-file artifact grows from roughly 598 KB to 967 KB as a result; it still opens from `file://` with no server and makes no network requests.

- A database holding text saved before that change is converted once, on a prompt that says exactly how many fields and records are affected and how many checklist items will become ✓ / ○ bullets. A backup is written first and the conversion does not run unless that save succeeds, so cancelling it changes nothing. The update can be declined — older text keeps displaying correctly either way — and RADAR offers again next time it opens. When it finishes, a summary reports what changed, and the same conversion is applied to backups exported before the change when they are imported (backup format version 5).

- The note composer on the Notes page no longer has the solid accent bar down its left edge. Its border, tinted background, and heading still mark it as the writing area, whether you are writing a new note or editing an existing one.

- The Notes page header no longer carries a descriptive subtitle under its title.

- The backup control has moved out of the header to the bottom of the left sidebar, where it replaces the plain "Last backup …" line that sat there. It still reads "Backed up today" / "Backup 3d ago" / "No backup yet", still turns amber when a backup is overdue, and still exports a JSON backup when clicked; the exact timestamp and the count of changes since remain in its tooltip. Narrow windows have no sidebar, so it stays in the header there.

- The search palette now has a close button beside its input, so it no longer has to be dismissed from the keyboard. Escape and clicking outside the palette still close it, and the button's tooltip names the Escape shortcut.

- Global search (Ctrl+K) no longer lists every page in the app before you type. The empty palette now shows only what it searches, and pages remain findable by typing their name. Navigation still belongs to the sidebar.

- The topbar search control is now a labelled "Search…" field with a Ctrl+K hint instead of a bare magnifier icon. It opens the same search palette, which is still where you type; on narrow windows it collapses back to the icon.

- The header no longer shows a permanent "Stored locally" chip. That chip now appears only when it has something to report — "Saving…" while a write is in flight, or "Save failed" if one does not complete. The backup chip next to it is unchanged.

- Employee overview summary cards now act as quick filters for overdue tasks, training due, stale performance input, employees currently on leave, and employees currently on travel. Selecting an active card again clears the filter.

- The employee overview table is now focused on operational awareness: Name, Competency, IPT, Training, Leave, and Travel. Title, employee status, task counts, and last performance input no longer crowd the table.

- Employee dropdowns across RADAR are now consistently ordered alphabetically by the displayed employee name.

- Leave and Availability now has the same employee dropdown filter as Telework. It filters both the list and calendar views and works alongside Show past leave.

- Board cards now show only the Done action on hover or keyboard focus. The redundant left and right movement buttons are removed; drag-and-drop and the existing `[` / `]` keyboard shortcuts still move cards between columns.

- Notes is now a deliberately simple scratchpad: write with the rich-text editor directly at the top of the page, scan notes in a responsive three-column card grid, and edit existing notes in that same composer without opening a modal. Purpose types, review queues, pinning, contextual links, and note-to-task/performance actions no longer appear in the workflow. Existing note content remains intact and continues to participate in search, backups, activity history, and Archive.

### Added

- Web addresses in rich text are now links. Typing or pasting a full address turns it into one as you go, and a Link button in the editor toolbar attaches an address to whatever text is selected — so "the telework policy" can carry the link instead of the address sitting in the middle of a sentence. The same button edits or removes the link under the cursor. Links open in your browser in a new tab; in the desktop app they open in your default browser rather than inside the RADAR window. Where text is displayed rather than edited — a note, a meeting note, a check-in — a link is an ordinary click. Where it is only ever seen in an editor, a task description most of all, **Ctrl+click** opens it, the same gesture Word uses; a plain click still just places the cursor. Holding Ctrl turns the pointer into a hand over a link, so the gesture shows itself the way it does in Word, and the Link button's tooltip names it too. With the cursor inside a link that button also offers Open, so the link can be followed without a mouse. Addresses are limited to web and email links, and anything else is refused when it is typed and again when it is displayed, so a note from an imported backup cannot turn a click into something else. An address that fails that check still shows its text — the words are never lost, only the link. Notes saved before this change are unaffected and are read as they always were.

- The board page can now show the same tasks as a sortable list. A Board / List toggle sits beside the page title, which names the view you are in; there is no second page and no new entry in the sidebar. Both views read the same working set, so the search box, employee, competency, project and priority filters, and count pills all apply unchanged when you switch. The list has a row per task with Task, Assignee, Project, Column, Due, Priority, Status, and the same Done action as a board card; clicking a heading sorts by it and clicking it again reverses the order. Tasks with no due date, no assignee, or no project stay at the bottom in both directions rather than crowding the top. Priority sorts by rank rather than alphabetically, and sorting by Column — the default — reproduces the board's own order, so switching views never rearranges work that was arranged by hand. A task's column can be changed from its row, which applies the same Open/Waiting status rules as dragging its card between lanes. Hand-ordering within a column remains the board's job. The view resets to Board when RADAR reopens.

- The employee overview has a Check-ins tab listing every check-in recorded for that person, newest first, with its date, interaction type, a marker where follow-up was flagged, and the summary itself. The date and the edit control both open the check-in in the same dialog used to record one, which can now correct an existing entry's date, type, summary, and follow-up flag. The roster's last check-in date only ever moves forward, so backdating or correcting an entry cannot hide a more recent one.

- Leave and Availability now includes Travel Comp, Scheduled Overtime, and Non-Scheduled Overtime in the Type menu. The leave form's broader “Workload impact note” label is shortened to “Notes,” Approved is the default status for new records, and an optional positive Hours value appears in the form, leave list, employee profile, and backups.

- Notes: rich-text capture and inline editing on the Notes page, plus capture from the top bar, Today, or the J shortcut; a responsive card grid, search, backup/restore, browser and desktop persistence, activity history, and Archive recovery.

- Two new Glass looks in Settings → Appearance: panels render as translucent, frosted layers over a soft ambient backdrop tinted by the selected color theme, in both light and dark mode. Glass keeps content panels calm and frosts only the chrome; Glass+ turns the translucency and ambient color up and frosts cards, tables, and board columns too. The standard solid look remains the default; the choice is per-database, travels with backups, and combines with every existing theme and palette. Frosting is presentation only — anyone whose system asks for reduced transparency automatically gets the standard opaque surfaces, printing is unaffected, and status colors stay solid for legibility. Native dropdown lists and date-picker popups now follow the app theme (dark popups in dark mode) everywhere, and stay solid under glass so they never wash out.

- Employee profiles gained three built-in fields under Assets and requirements: Gov Passport and SIPR Account (Yes / No / In process) and Passport Expiration (date). They behave like every other profile field — editable on the profile, searchable, exportable, and available to the MCP server by label — and existing databases pick them up automatically without losing any profile customization.

- Telework requests are now tracked against the bi-weekly pay period allowance. The situational request list shows everything from the last 30 days plus all upcoming requests (denied and cancelled ones included — they are part of the record of who asked for what), grouped by pay period with the current period marked. Each row carries that employee's running use for its period — "2 of 2", red when over — and the group header names how many people are over. Pending requests count toward the tally so a third request is visible before it is approved; denied and cancelled ones read "Not counted". Requests spanning a period boundary split their days across both periods, and weekends inside a range are not counted as telework days. Settings gained a Telework and pay periods card: days allowed per pay period (default 2), the pay period start date the bi-weekly cycle counts from (defaulting to the federal calendar, where the July 2026 periods begin on the 12th and the 26th), and how far back the list reaches. The card shows the resulting current pay period so the anchor can be confirmed at a glance. The CSV export gained telework days, pay period, days used, and allowance columns.

- Travel now tracks the whole trip lifecycle. Vouchers can be marked submitted (or reopened) from an expanded row, and trips that fall through can be cancelled instead of deleted — the record is kept, the trip stops counting as an absence on the calendar and availability report, and no voucher is expected. The list groups rows by where each trip stands — Voucher due, On travel now, Upcoming, then Completed and Cancelled — with quick-filter pills above it showing the counts. A returned trip stays on the list until its voucher is settled, so nobody quietly drops off the list still owing paperwork; completed and cancelled trips appear only under "Show past travel". Cancelling, marking, and reopening a voucher each write an activity entry and offer Undo, and the CSV export gained trip status, voucher status, and voucher submitted columns.

- Board summary pills are now quick filters. Click Due soon, Overdue, Waiting, or High priority to show only matching cards while retaining the current search and dropdown scope; click the active pill again, the Tasks pill, or Clear filters to return to the full board. Selected pills have a visible checkmark and accessible pressed state.

- Global search (Ctrl+K, or the magnifier in the top bar): one palette that searches tasks, employees, projects, meeting notes, and performance inputs — including inside rich-text bodies — and doubles as page navigation. Results are ranked (title matches above body matches, capped per type), fully keyboard-driven (arrows, Enter, Escape), and open the actual record: tasks open the editor, employees open their profile, and meetings, performance inputs, and projects expand in place on their page. Archived records are excluded; the Archive page remains the place to search those.

- Activity page (System section): the full audit trail is now inspectable — filter by record type, action, or summary text, page through history, and jump back to records that still exist. Alongside it, an activity retention policy: entries older than a configurable window (default 365 days; 0 keeps everything) are pruned automatically at startup so years of daily use never slow the app down. The prune itself is recorded as a maintenance entry, and the setting lives under Attention rule thresholds in Settings.

- Optional MCP server (`mcp/`, development-machine tool) that points an LLM client you already use — Claude Code, Codex, Claude Desktop — at your RADAR database. It can list and search people, tasks, and projects, run RADAR's attention engine, read the activity log, and record work: create and update tasks (including archive/restore), update employee profile fields by their configured labels (built-in and organization-defined, with per-type validation for dates, yes/no, and choice options), add employee notes, and log check-ins. It uses your existing LLM subscription and holds no API key; the server itself makes no network calls. Writes follow the same contract as the app's own service layer — the read and the write share one transaction (a concurrent edit in the app is never reverted from a stale read), record, activity entry, and backup counter commit together, board column and status stay in sync, nothing is hard-deleted — and an ambiguous name is an error listing candidates rather than a guess. The shipped browser and desktop artifacts are unchanged and still make no network calls. See `mcp/README.md`.

- The desktop app now notices when another process writes to the same `radar.db` and reloads automatically, showing a toast. This keeps RADAR usable while the MCP server records work in the background: without it, those records would stay invisible and editing the same record afterwards would silently overwrite them from stale memory.

- Employee profiles are now configurable in Settings. Organizations can rename and reorder sections and fields, add text, date, yes/no, contact, and choice fields, and archive fields without deleting saved employee values. Each section in the editor starts collapsed and expands with its hamburger toggle to keep the card manageable. Profile editing, display, search, backups, and employee CSV exports all use the configured structure. In the employee CSV export dialog, all profile columns are off by default and must be selected per export.

- Employee Overview notes now use the shared rich-text editor for adding and editing notes, with safe formatted rendering for saved entries.

- Employee profile records now open their existing editors directly from the relevant tab. Performance inputs and meeting notes open in place, while training, leave, telework, travel, and awards link to the exact record in their owning workflow; recent performance and meeting cards on Overview are editable too.

- Rich-text fields now support underlined text through a toolbar button, Ctrl+U, and the readable `++text++` backup syntax. Underline safely combines with bold and italic and remains plain text in search and exports.

### Fixed

- Performance and Activity no longer paint an opaque background behind their filter rows, which showed as a flat band cutting across the page's ambient theme color around the search box and dropdowns. Both now match Meeting Notes, where the same fix was already made.

- Meeting Notes no longer paints an opaque background behind its filter row, allowing the page's ambient theme color to remain visible around the controls.

- Rich-text editor: a line that merely looks like a list is no longer turned into one. "1985. A good year." used to come back as "1. A good year." the next time the record was opened — the year silently eaten — and lines starting with a dash or a "#" became bullets and headings against your wishes. Those lines are now kept as the prose they are. Pasting a genuine list still makes a list: dashes, asterisks, "#" headings, and "- [ ]" checkboxes are recognized when pasted onto a blank line, while numbered prefixes stay as text, because a number followed by a full stop is a sentence far more often than it is a list item. Pasting into the middle of a sentence always inserts plain text.

- Rich-text editor: typing no longer fights phone keyboards or any input method that composes characters. The editor tidied its own contents after every keystroke, and doing that mid-composition cancels it, which is what broke mobile autocorrect, accented characters, and candidate windows. The tidy-up now waits until the word is finished, and keys being used to pick a candidate are no longer mistaken for formatting shortcuts.

- Rich-text editor: reaching a field's character limit now says so instead of silently refusing to accept typing, an over-long paste reports how much was left out rather than trimming in silence, and a remaining-character count appears as a field fills up. Applying bold or a checklist can no longer push a note past its limit and have the save rejected afterwards.

- Rich-text editor: the formatting buttons now show which formats apply where the cursor sits, rather than giving no indication at all. The toolbar is also a single stop when tabbing through a form, with arrow keys moving between its buttons, so tabbing out of a note reaches the next field instead of walking through seven buttons.

- Rich-text: a list nested inside another list no longer runs its words together when flattened — "Parent" followed by "Child" came out as "ParentChild". Checklists can also now be ticked directly in a read-only view, wherever a screen chooses to offer it, instead of only inside the editor.

- Leave, telework request/agreement, and award list rows now open their edit dialogs directly instead of expanding inline details. Their first-cell name or title remains keyboard accessible, and deep links open the exact record editor too.

- Expanded meeting previews now use a single-column reading flow, with action items directly below the meeting discussion instead of beside it.

- Desktop title bar: the minimize/maximize/close buttons no longer cast the standard button drop shadow, which was blotting out the header separator line beneath them and drawing faint seams between the buttons.

- Rich-text editor: switching a checklist to a bulleted or numbered list no longer strands the field in an undeletable state. The conversion now preserves item text, Backspace on an empty checklist item removes the item cleanly (and works when the checkbox itself has keyboard focus, where it previously did nothing), and degenerate list structures are repaired automatically after every edit.

### Changed

- Board cards no longer show the "<" and ">" column-move buttons on hover; Done is the only quick action there. Cards still move between columns by dragging, by the `[` and `]` keys when a card is focused, and from the task editor.

- Reports has been removed from the app for now so a different reporting approach can be designed later. It no longer appears in navigation, routing, or global page search.

- Training matrix status cells no longer show the standard button outline and shadow. Their status indicators, hover feedback, click behavior, and keyboard focus ring remain intact.

- Employee pages now open on Profile, with Notes at the top. The redundant Overview tab and its repeated summaries have been removed; the dedicated Tasks, Performance, Meetings, and Activity tabs remain available for those records.

- Read-oriented list pages share an expanding-row interaction: Travel exposes trip details, Training expands the tracking roster, and Projects expands linked tasks. Leave, Telework (requests and agreements), and Awards keep the faster edit-oriented behavior, opening the existing dialog directly from a row click or keyboard-accessible name/title button.

- The Meetings and Performance pages replace their two-column list-and-preview layout with full-width tables whose rows expand in place. Clicking a row (or its chevron, which is keyboard-focusable) opens an inline detail area directly beneath it showing the full formatted content — Discussion and Action Items for meetings; Context, Action, and Result / Impact for performance inputs — along with the record's actions (edit, archive/delete, follow-up task, status change). Multiple rows can be open at once, and the Performance "By Employee" view keeps its grouped headings. The Coverage table is unchanged.

- The task editor (open task and new task) now opens as a full page in the main content area instead of a dialog: clicking a card or New task swaps the page to the editor, and closing it (✕, Escape, Save, or Cancel) returns to the page you were on. Sidebar navigation while editing saves your changes and goes to the chosen page.

- Meeting notes open the same way: creating or editing a note from the Meetings page or an employee's profile swaps the page for the note editor, and closing or navigating away returns to where you were. Dismissing with in-progress changes still saves them (Cancel remains the explicit discard), including when you navigate away mid-edit.

- Performance inputs now open as a full page in the main content area, matching the task and meeting-note editors for both new and existing inputs.

- Other data-entry forms use centered modal dialogs instead of right-edge slide-over panes. This covers quick add, employee add/edit and profile details, check-ins, and the awards, leave, travel, telework, training, and project forms. Focus trapping, Escape handling, focus restoration, and unsaved-change prompts are preserved.

- Reorganized the sidebar navigation: the Work section (Board, Calendar, Today, Projects, Meetings) now sits above the People section, and Board, Calendar, and Today — previously ungrouped at the top — are part of Work.

- The Wails desktop app now starts maximized by default while retaining the Windows taskbar and RADAR window controls. The maximize/restore button can return it to the configured 1280×860 window.

- Extended rich-text editing to the performance input Context, Action, and Result / Impact fields, and rendered those fields as formatted text on the performance detail panel and employee accomplishments. Plain-text exports and search continue to read the flattened text, so formatting never leaks into reports or filters.

- Added safe, offline rich-text editing for task descriptions and notes plus meeting discussions and action items. The reusable editor supports bold, italic, headings, bulleted and numbered lists, checkboxes, keyboard shortcuts, and preview while preserving existing plain-text records and readable backups.

- Softened the focus ring on form fields app-wide: focused inputs, selects, textareas, and the rich-text editor now show a subtle accent tint instead of a bright accent border, and the rich-text editor shows a single ring around the whole control instead of doubling one inside the toolbar. Keyboard focus outlines on buttons and cards remain full strength.

- Rich-text fields now edit in a single live-formatted view: formatting appears as you type instead of behind a separate Write/Preview toggle. Typing shortcuts (`- `, `1. `, `## `, `[] ` at the start of a line) convert to lists, headings, and checklist items on the spot — including on the very first line of an empty field — checklist boxes toggle with a click or keyboard, and pasted content is inserted as plain text. Records are still stored in the same readable plain-text syntax, so existing notes and backups are unaffected.

- Board column names can now be renamed in place: double-click a column name (or focus its header and press F2), then press Enter or click away to save. Escape cancels the edit.

- Replaced the duplicate native Wails title bar with a frameless desktop window. RADAR's existing
  header is now the draggable title area with minimize, maximize/restore, and close controls, while
  the RADAR title remains available to the Windows taskbar. Replaced the default Wails taskbar icon
  with the same blue-gradient radar mark used in the application header. Double-clicking the open
  header area now toggles the desktop window between maximized and restored sizes. The desktop
  header is also more compact to preserve additional vertical workspace.

- Redesigned Meeting Notes and Performance for faster review. Both now use compact, keyboard-accessible
  record lists with a selected-record detail panel and responsive stacking. Performance adds searchable
  All Inputs, By Employee, and Coverage views with sorting and integrated coverage navigation.

- Added advanced desktop Settings actions to open a validated existing RADAR `.db`, create a new
  database at an exact filename and location, remember the active file, and open its containing
  folder in File Explorer. Settings now explains database switching behavior and safeguards.

- Fixed portable desktop databases opening at the correct path but appearing empty or stale when
  `radar.db` had been copied without SQLite's WAL companion file. Desktop commits now remain in the
  single `.db` file, and a regression test verifies a live database-file copy retains its records.

- New browser and desktop databases now start in dark mode by default. Existing saved theme
  preferences remain unchanged.

- Visual polish pass (decorative only; all motion respects reduced-motion preferences):
  - The board now fills the window exactly — no permanent window scrollbar; long lanes scroll
    their own cards internally.
  - Hovering a row in any data table (Today, Employees, Training, Leave, …) slides a small
    accent tick into the row's leading edge as a second, non-color cue that the row is clickable.
  - The brand tile shows a slow rotating radar sweep behind the icon.
  - Board column headers carry a soft wash of their own status color, and the header status dot
    gets a matching glow.
  - Every dialog carries a thin accent gradient hairline across its top edge.
  - Empty-state panels show an animated radar "ping" (steady accent dot with expanding rings).

- Removed the task-level **Waiting on**, **Waiting reason**, and **Follow-up date** fields and the
  follow-up-date alert. Existing values are removed when the app starts or an older backup is
  imported; the Waiting status and its age-based attention alert remain.

### Fixed

- Editing an imported or previously detailed project, award, leave, telework, or travel record no
  longer clears fields that its quick form does not expose.
- Employee-deletion confirmation now lists travel records and every linked record that will be
  retained but unlinked (tasks, meeting attendance, project leadership, and training assignment).
- Record writes, activity history, backup-change metadata, and cascading deletions now commit as a
  single transaction. A failed cascade leaves both memory and storage unchanged.
- Backup export no longer clears the backup reminder until the user confirms the downloaded file
  exists. Replacing data after an export is impossible until that confirmation succeeds.
- Backup import now has versioned format migration, checksum/count verification, strict record and
  settings validation, duplicate-ID and duplicate-training-record detection, and import limits.
- Travel and telework month views now render all weeks in six-row months. Telework agreement alerts
  and travel/award alerts open the relevant record instead of a generic, filtered list.
- Default Waiting and Complete board lanes now synchronize task status, including completion moving
  a card to the Complete lane.
- CSV exports neutralize spreadsheet formula prefixes, and employee CSV exports default to a
  minimal operational column set; sensitive columns require an explicit choice.

### Added

- Optional Wails v2 Windows desktop distribution backed by a local SQLite database, with atomic
  DataStore operations, native save dialogs, portable-database mode, Settings database details,
  Go/TypeScript contract tests, and desktop build/launch smoke commands. The existing self-contained
  `file://` browser artifact remains supported and has no desktop runtime dependency.

- Title-first **Quick Add** task dialog (`Q`) for rapid capture without opening the full task editor.
- Attention severity/summary filters, collapsible top-N groups, Travel and Award lookahead items,
  privacy-aware employee export selection, responsive compact navigation, and accessible employee
  tabs/navigation state.
- Single-writer IndexedDB protection, safe takeover/retry screens, and a coherent point-in-time
  snapshot for backup export.
- `npm run verify` and stricter single-file build checks that fail if JavaScript or CSS is not
  successfully inlined for `file://` operation, plus `npm run smoke:file` for an Edge-based
  first-run/reload persistence probe of the actual artifact.

### Changed

- Board remains RADAR's default cockpit. Today is enhanced as an action queue but is not the startup
  page.
- Dialogs now restore focus, begin at the first useful field, avoid disabled controls in the focus
  trap, and warn before accidental backdrop/Escape dismissal of changed forms.
- Unmodified single-key shortcuts can be disabled in Settings.

### Fixed
- Dialog footers with a Delete button (Leave, Situational Telework, Projects) no longer show an
  uneven gap next to Delete. The layout spacer only pushed content apart inside toolbars, so in
  those footers it collapsed and merely doubled the gap beside Delete; it now separates Delete to
  the far left consistently, matching the Awards dialog.

### Changed
- Browser storage is now treated more explicitly as RADAR's working copy, not the durable copy:
  backup reminders default to daily after changed records (or 10 changed records), legacy default
  settings migrate to that posture, and the backup attention item stays quiet when nothing has
  changed since the last export.
- Meeting notes now auto-save when you dismiss the dialog (click outside it, press Escape, or use
  the ✕) instead of discarding your edits, as long as a title is present and something changed. If
  the title is still empty the dialog stays open with the "Title is required" message so nothing is
  lost. The **Cancel** button remains the explicit way to discard changes.
- Row and dialog action buttons for Edit, Delete, Archive, Restore, and Remove are now icon
  buttons (pencil / trash / archive box / restore) instead of text, for a cleaner, more compact
  look. Each keeps an accessible label and a hover tooltip, and the destructive ones stay neutral
  until hovered so lists aren't a wall of red. Labelled "Add …" actions remain text buttons.

### Added
- A compact top-bar **Export JSON** button now sits beside the save-status chip, so full backups
  can be exported without opening Settings.
- The app shell now shows a recovery banner when no RADAR records are found in the browser, with a
  direct path to Settings -> Import backup for cases where managed browser storage was cleared.
- Settings now reports browser persistent-storage status, storage estimate availability, and offers
  a "Request persistent storage" action when the browser exposes that API. The page also makes clear
  that enterprise cleanup or profile policy can still remove browser data.
- New **Travel** section (under People) for tracking who is on travel: destination, travel dates,
  IPT concurrence, DTS authorization status and ID, and the DTS voucher due date (which defaults to
  5 days after the return date but can be overridden). Includes list and calendar views, add/edit/
  delete, per-employee filtering, a "show past travel" toggle, voucher due-soon/overdue badges, and
  CSV export. Travel records are removed with their employee like other people records.
- Projects can now be deleted, from either the row Delete button or the Edit Project dialog. A
  confirmation dialog lists how many tasks, meeting notes, and performance inputs reference the
  project; those records are kept but unlinked from the project so nothing points at a project
  that no longer exists.

### Changed
- Leave list is simpler: the advisory "Warnings" column and the ERP "Verified" column (and the
  "Mark verified" action) are gone, and the Add/Edit Leave dialog no longer has a "Verified against
  ERP on" field. Existing verification data on records is preserved but no longer shown or edited.
  The Leave and Situational Telework list views now use the standard page width (matching the
  Training and Awards tables) instead of stretching edge to edge; each page's calendar view still
  spans full width.
- Performance inputs are now edited by clicking the card itself instead of a separate Edit
  button. The date acts as the keyboard/screen-reader handle, the inline Status dropdown still
  works without opening the editor, and selecting text to copy no longer triggers an edit.
- The Leave, Situational Telework, Awards, Training requirements, and Projects lists now open the
  editor when you click a row, replacing the per-row Edit button. The first cell (employee name,
  award title, requirement, or project name) stays a focusable link as the keyboard/screen-reader
  path; Delete, Track, Add task, and Mark-verified remain explicit buttons; and selecting text to
  copy no longer triggers an edit. On Projects, a disclosure caret next to the name expands the
  task list (previously the name itself toggled it).
- Row-title links in data tables are now styled as ordinary text that reveals the accent color on
  hover, rather than always-on blue links.
- Employee directory refresh: summary tiles at the top (overdue tasks, training due, employees
  with no performance input in 30+ days, on leave now — all reflecting the current filters),
  sortable columns (Name, Competency, Open, Overdue, Training due, Last input; numeric columns
  sort worst-first on first click), status shown as a badge, an "On leave" badge when leave is
  in progress, stale or missing performance-input dates highlighted, right-aligned numeric
  columns, em-dashes for empty cells, and click-anywhere rows to open the employee detail page
  (the name link remains the keyboard path). CSV export follows the on-screen sort order.
- Task categories have been removed: the category field on tasks, the colored category chip on
  board cards, the board's category filter, and the Task categories section in Settings are all
  gone. Board columns and tags cover the same organizing needs with less bookkeeping. Existing
  data and old backups still import cleanly; the stored category value is simply ignored.
- Task status is simplified to Open, Waiting, and Complete (Cancelled is still recognized in
  imported data). The old workflow-stage statuses — Not Started, Planned, In Progress, Needs
  Review — duplicated the customizable board columns and are now collapsed into "Open"
  automatically when existing data or a backup is loaded. Board column placement is unchanged.
- Employee creation is now lighter-weight: competency is optional, and title/contact/IPT-style
  details live in the employee profile instead of the initial add dialog.
- Employee directory and CSV export now use "Title" and "Integrated Product Team" terminology;
  the CSV export includes the new employee profile fields.
- Removed the persistent data-use caution footer and matching About-page caution text.
- Competencies are now configurable in Settings instead of being seeded as fixed first-run values.
  Active competencies appear in employee forms and training bulk-selection shortcuts; inactive
  competencies remain attached to existing records and can be reactivated.
- Meeting note linked employees now use an add picker with removable selected employees instead
  of rendering every active employee as a checkbox.
- Reports has been removed from the active navigation for now; the current page was not adding
  enough value compared with the focused Today, Employees, Performance, Training, and export views.
- Sample data now represents a larger supervisory workload: 40 fictional employees, 10 training
  requirements, mostly supervisor-owned task cards, and broader performance input, leave,
  telework, meeting, award, and check-in examples.
- Training redesign: due dates and assignment now live on the requirement instead of on each
  employee's record. An annual requirement holds one shared due date for everyone (move it
  forward when the next cycle starts and completions reset automatically); a "repeats after
  completion" schedule derives each person's expiration from their completion date. Requirements
  apply to all active employees by default (new hires inherit them automatically) or to a
  selected list of employees for one-off needs. The bulk-assign toolbar and the category field
  are gone.
- New per-requirement roster view (the "Track" button): employees sorted incomplete-first with
  one-click "Complete", multi-select + shared completion date for bulk entry, and Undo. The
  matrix is now an optional compact overview (symbol + color per cell, click to edit details);
  per-employee due-date overrides, waivers, and verification dates remain in the details dialog.
- Training matrix cells now show plain colored status marks instead of pill badges, and the
  employee-name column shrinks to fit the longest name so the requirement columns start closer
  to it. Cells remain clickable (with a hover highlight) to open the record editor.
- Situational telework tracking is simplified to the fields that matter: Employee, Status,
  Request received, Telework start, Telework end, and Notes. Status is now just Pending, Approved,
  Denied, or Cancelled (the earlier draft/pending-employee/pending-supervisor/pending-approval/
  active/expired workflow states are gone from this view). The schedule/coverage, email-record,
  and reviewed-on fields were removed from the form, list, and CSV export.
- Employee profiles and the Today page derive training status from the same shared
  rule, so an employee with no record still shows as due once a requirement applies to them.
- When many employees are due for the same requirement, the attention list shows one aggregated
  line (for example "Annual Cybersecurity Awareness — 12 employees") instead of one row per
  person.

### Added
- Completing the performance-input loop: after saving a new performance input created from a
  completed task, the app now offers to archive that task (Undo available). Together with the
  existing completion prompt, the flow is complete task → create prefilled performance input →
  archive the task, each step confirmed and skippable.
- Employees can now be permanently deleted, from the employee page header or from the inactive
  employees list in the Archive. Deletion asks for confirmation with an exact count of what goes
  with it: the employee's performance inputs, training records, leave, telework, awards,
  check-ins, and notes are deleted; tasks and meeting notes are kept but unlinked, and project
  lead / training assignments are cleared. Marking an employee inactive remains the
  recommendation when history might still be needed.
- Employee notes: the Overview tab of each employee now has a Notes section for standing
  things to remember about the person (preferences, goals, constraints) — distinct from dated
  check-ins. Notes can be added, edited, and removed inline; removal archives the note with an
  Undo toast, and all changes appear in the employee's activity log. Notes are included in
  backup export/import and in the sample data.
- Employee profiles now include a Profile tab for administrative and contact details: EDIPI,
  PERNR, series, location, phones, employee-specific project and project lead, IPT lead,
  computer asset, gov phone, CSWF data, financial statement/drug test flags, telework agreement
  valid-through date, and clearance.
- Calendar page (sidebar, between Board and Employees): a combined month view showing task due
  dates alongside leave days and situational telework days (matching the Telework page's
  calendar). Each layer — tasks, leave, telework — can be toggled independently (tasks on by
  default, leave and telework off), and the whole view can be filtered by employee.
- Drag a task chip to another day to reschedule it, or drop it on the "No due date" tray to
  clear the due date. Keyboard alternative: focus a chip and use `[` / `]` to move the due date
  by a day, `{` / `}` by a week (Enter opens the task detail, where the date can also be edited
  directly). Reschedules are recorded in the activity log.
- Each day has a hover/focus "+" button to create a task due that day; leave and telework chips
  link to their respective pages.
- Performance inputs can now be edited after creation: each input on the Performance page has an
  Edit button that reopens the full Context/Action/Result/Impact form (previously only the status
  could be changed).
- "Import from task" inside the performance input form (new and edit): pick any of the selected
  employee's tasks (or any task, if no employee is chosen) and pull its details into the form.
  The task title and completed checklist items become the Action, the description becomes the
  Context, completion notes become the Result, and the employee, project, and completion date
  carry over. Importing only fills fields that are still empty — text already typed is never
  overwritten, and a notice lists any fields that were kept.
- The existing task-to-input shortcuts (the prompt after completing a task, and the Today page's
  "→ Performance input" button) now use the same richer mapping, so they also prefill Context and
  Result from the task's description and completion notes.

- Color themes: Settings → Appearance now offers six accent palettes — Default (blue), Ocean,
  Forest, Violet, Sunset, and Graphite — each with matching light and dark variants. The choice
  is saved with settings and included in backups; older backups load with the Default theme.

### Changed
- Dark mode now uses flat neutral greys (in the style of VS Code's dark theme) instead of the
  previous blue-tinted dark palette.
- Task dialog: the Notes section now sits below the Checklist section (previously side by side),
  so both get the dialog's full width.

### Fixed
- Restore from backup ("Replace Database") failed with "Import failed: Failed to execute 'put'
  on 'IDBObjectStore': #<Object> could not be cloned". The parsed backup was held in Svelte
  `$state` (a Proxy), which IndexedDB's structured clone rejects; the package is now unwrapped
  with `$state.snapshot` before being written, matching every other persistence path.

## 0.1.2 — 2026-07-04

### Changed
- Cleaner, Planner-style board cards: tags no longer appear on cards, and the redundant status
  badge was removed (the column already conveys it). Cards show only the category label, title,
  project, relevant date/priority/waiting chips, and assignee.
- New "Show on card" option (task detail): choose to preview either the description (3-line
  clamp) or the checklist directly on the card, Planner-style. Checklist items shown on a card
  can be checked off in place without opening the task; progress (for example "2/3") moves to
  the card footer while the preview is visible.
- Sample data now demonstrates both previews.

## 0.1.1 — 2026-07-04

### Changed
- Full visual redesign: refreshed design tokens (cool neutral palette, larger radii, layered
  shadows, refined dark theme), modern data tables with row hover, gradient primary buttons,
  accent-striped stat tiles, restyled empty states.
- App shell: icon-based side navigation (bundled inline SVG, no external icon fonts), pill-style
  save-status chip, quick light/dark theme toggle in the top bar, backup age moved to the
  sidebar footer.
- Board (building on the Planner-style pass): retained bucket colors, category label chips,
  assignee avatars, inline per-column task add.
- Dialogs and toasts: elevated surfaces, larger radii, subtle open animations (disabled under
  reduced-motion preference).
- Removed backdrop-filter frosted-glass effects in favor of solid surfaces for reliability on
  managed enterprise browsers.

## 0.1.0 — 2026-07-04

Initial implementation from the project plan (phases 0–6, plus a basic awards list).

### Added
- Phase 0 environment test page (`environment-test/index.html`): standalone browser-capability
  probe with persistence-across-restart procedure and exportable diagnostic report.
- Svelte 5 + TypeScript (strict) + Vite application skeleton; hash routing that works from
  `file://`; light/dark/system theme; persistent data-classification footer notice.
- `DataStore` abstraction with `IndexedDbDataStore` (working storage) and `InMemoryDataStore`
  (fallback + tests). Automatic fallback with a visible "Memory-only storage" warning.
- Task model with notes, checklists, tags, source-system references, waiting metadata, and
  activity history. Quick Add (title-only, <15s capture) and full task detail dialog.
- Kanban board: six default columns, HTML5 drag-and-drop with placeholder and Escape cancel,
  keyboard movement alternative, gap-based ordering with renormalization support, filters
  (search/employee/competency/project/category/priority), completed-cards visibility window.
- Attention engine (pure, tested): overdue, due today, due soon, reminder reached, follow-up
  reached, waiting too long, stale; employee rules (no recent input/check-in, multiple overdue);
  training due/expiring; leave begins soon; telework pending/expiring/expired; backup age and
  change-count rules. Every item carries reason text, severity, and suggested action. Snooze
  with persisted expiry.
- Today dashboard: summary counts, grouped attention queue, 14-day lookahead strip, recently
  completed with performance-input conversion.
- Employee directory + 360° profile with tabs and check-in (EmployeeInteraction) recording.
- Projects directory with inline task lists.
- Performance inputs: CARI structured capture, completion conversion prompt, coverage table,
  grouped review, plain-text export.
- Training requirements, bulk assignment, matrix view, completion with expiration calculation.
- Leave and telework tracking with verification dates and advisory overlap warnings.
- Employee CSV export.
- Backup: full JSON export package with record counts; import with validation, preview,
  export-current-first option, and confirmed replace. Typed-phrase "reset all data".
  Database health check (orphan references, record counts).
- Sample (fictional) seed data.
- 48 unit tests (dates/boundaries, due states, attention rules, board ordering, backup
  round-trip and rejection cases).
- Build pipeline: relative-path build, post-build inlining to a self-contained
  `supervisor-assistant.html`, and a no-network verification scan that fails the build on any
  external reference.

### Known gaps (planned for later phases)
- Recurring task templates (Phase 7), saved views, global search, bulk actions, import merge
  mode, print-friendly report views, employee merge tool, evaluation cycles UI.
