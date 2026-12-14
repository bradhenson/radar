# RADAR workspace preview

The redesign is on `codex/radar-workspace`. Open `dist/radar.html` in Edge or run the optional Windows build at `desktop/build/bin/RADAR.exe`. The board is still the starting page.

The task board always uses a short header. Use the sun or moon to switch between light and dark, or choose a color under **Settings → Appearance → Color theme**. The sidebar, logo and primary buttons follow your choice. **Density → Compact** tightens the rows and hides the illustration on Today and Projects, which otherwise appears in larger windows.

## Try a planning session

1. In **Tasks**, select **Plan week**. Expand a day to review team commitments. Drag a task onto that day or activate the date on its card and choose a day with the keyboard. Check any leave, travel or telework shown for the assignee. The due date changes across RADAR and the card stays in its lane. Use **Undo** to reverse the change.
2. Select a project label on a card. **Projects** opens that project's details with tasks and linked meetings. Select **Open board** to work on just that project. Choose **New Task** and the active project is already selected.
3. Select an assignee on the board to visit their profile. The open-task count on a profile or in **Employees** brings their tasks together on the board.
4. In **Today**, select a summary to narrow the attention queue. Use the board icon beside a task to bring that card into focus. **Next 14 days** opens the full agenda. Select an entry to open its record.
5. Press **Ctrl+K** to capture work or find a record. Collapse the sidebar for more room on a smaller screen.
6. On a wide board, select a person's initials beside the search box to see their tasks. Select the same initials again to clear the choice. **Filters** includes the full employee list at any window size.
7. Open a task to edit its description and checklist alongside its project, assignment and schedule. The two columns stack in smaller windows.

## What stays local

- The week planner reads the same local records as the other views. It always shows the team's commitments, even on a filtered board.
- Board layout, planner dates and Today filters last for the session. Explicitly saved views remain in settings and travel with backups.
- No storage migration, runtime service or new dependency is required. **Saved locally** describes the working copy. Use **Export backup** for a separate file.

## Verification

Run `npm run verify`, then `npm run smoke:file` and `npm run smoke:workspace`. The browser checks use temporary profiles and fictional data. To capture light and dark previews in PowerShell, set `$env:RADAR_SCREENSHOTS = "release/preview"` before running the workspace check. For the Windows build and launch checks, see the [desktop instructions](README.md#optional-windows-desktop-artifact).
