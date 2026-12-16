<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## EVConnect interface changes

Read the [design system](../docs/design-system.md) and [project rules](../docs/AGENTS.md). Check the reference screen before changing a shared component.

- Start with the theme in `app/globals.css`, the controls in `components/ui` and the existing layout for the route. Extend a shared pattern where multiple screens need the same behavior.
- Keep the mountain photograph exclusive to the homepage. Login and setup use `AccessLayout`. Keep signed-in workspaces focused on the next task.
- Preserve accessible names, keyboard navigation, visible focus, phone layouts and the driver-only mobile build. Keep pilot shortcuts behind the demo flag. A role choice fills credentials and requires a separate submission.
- Use the [review checklist](../docs/design-system.md#review-checklist) before handoff. Report any untested states or unavailable dependencies.
