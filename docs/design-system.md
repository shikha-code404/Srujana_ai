# EVConnect design system

Use this guide when adding a screen, reviewing a change or deciding whether to extend a shared component. The [theme](../frontend/app/globals.css) defines the values. The [handoff](implementation.md) tracks adoption and outstanding work.

## Visual references

| Desktop sign-in · 1366 px | Driver registration · 390 px |
| --- | --- |
| <img src="design/login.webp" alt="Desktop pilot sign-in with a charging port photograph and four demo profiles" width="680"> | <img src="design/register.webp" alt="Phone layout with compact photograph and account progress indicator" width="195"> |

The desktop layout separates the story from the form. On a phone, the photo becomes a short banner so the first field stays within reach. The form keeps its reading order and the primary action spans its width.

## Choose the starting point

| Screen | Start with | What should draw the eye first |
| --- | --- | --- |
| [Homepage](../frontend/app/page.tsx) | BrandLink, full-width landscape and alternating sections | The promise, then **Get started**. Reserve `ghats-charging.webp` for this page. |
| [Login](../frontend/app/login/page.tsx) | [AccessLayout](../frontend/components/AccessLayout.tsx) with the charging port photo | The sign-in form. Keep sample profiles together under **Demo only** when enabled. |
| [Driver setup](../frontend/components/owner/SetupFrame.tsx) | SetupFrame inside the account flow | Current step, one question and one primary action. Preserve input when returning to a step. |
| Driver search and trip planning | [AppShell](../frontend/components/AppShell.tsx), map and equivalent list | Compatibility, availability at arrival and the next bookable time. Keep filters and selection on return. |
| Operator | AppShell and station timeline | Station, time, physical bay state and the next permitted action. Distinguish a finished charge from a vacant bay. |
| Planner | AppShell, map legend and detail panel | Selected layer, geography, period and units. Separate observed demand, forecast ranges and composite scores. |

Use the account photography only on the access screens. Inside a workspace, give the map, timeline or decision the space that photography occupies on public pages.

## Shared visual language

Use the [EVConnect wordmark](../frontend/public/evconnect-wordmark.webp) through [BrandLink](../frontend/components/BrandLink.tsx) in headers. The artwork includes the name. Keep the full mark on a light surface and retain the link’s accessible name and keyboard focus. The Android startup screen uses the same wordmark. Use the green plug by itself for the browser tab and native launcher, where the full name would be too small to read.

Use named Tailwind utilities from the theme. When introducing a color, check its meaning in the other roles and add the token once. Keep image position and overlay gradients local to the image.

| Intent | Theme names | Application |
| --- | --- | --- |
| Surfaces | `paper`, `limestone`, `sand`, `warm-border` | Warm page, grouped area, quiet control and divider |
| Text | `pine`, `charcoal`, `muted-ink` | Headings, body and supporting information |
| Action | `burnt`, `burnt-hover`, `burnt-pressed` | Primary action with white text, keyboard focus and active step |
| Dark photography | `hero`, `gold`, `apricot` | Backdrop, small location label and italic emphasis |
| Status | `avail`, `demand`, `danger`, `plum` | Availability, demand, problems and planning. Pair color with a label or symbol. Use the soft variants for tinted surfaces. |

- **Type.** Use Instrument Serif at normal weight for public headlines and setup questions. Keep italic emphasis short. Use Instrument Sans for controls, dense headings, dates and data. Use tabular figures for values that update in place.
- **Spacing.** Start with 20 px mobile gutters, 16 px between form fields and 24–32 px between sections. Keep sign-in at `max-w-md` and onboarding at `max-w-lg`. Allow content to grow vertically with errors or larger text.
- **Controls.** Reuse [Field](../frontend/components/Field.tsx) and the [UI primitives](../frontend/components/ui). Account inputs and primary actions are 48 px tall. Keep a persistent label, visible keyboard focus and a clear selected state. Use Lucide icons with consistent sizing. Give icon-only controls an accessible name.
- **Photography.** Use a compressed local WebP with responsive sizes. Inspect the actual crop at both extremes. Keep text over a quiet area with a contrast overlay. Decorative images use empty alt text. Keep functional information in HTML.

## Interaction and copy

Owner workspaces reuse BrandLink, the paper header, a pine selected navigation pill and a serif task heading with a short burnt italic accent. On phones the primary tabs stay at the bottom. Use a pine header for active passes and a quieter chronological list for previous visits. Use the shared footer for the booking simulation disclosure. Distinguish current bay status from availability for a selected time.

Trip Planner puts estimated arrival battery and the 15% reserve decision above the route map. Pair the highlighted route with a text label and show each option’s distance, time and traffic delay when known. Mark destination chargers separately from required stops. The list and pins use the same station names, and each charger card links to its available slots.

Use an action and its object where the consequence matters. Prefer **Reserve bay** or **Review charging details** over **Submit**. Show IST, rupees and the correct unit alongside each value. Keep kW and kWh distinct.

| Situation | Expected behavior |
| --- | --- |
| Loading | Use [States](../frontend/components/States.tsx) to reserve space and announce progress. Disable repeated submissions while pending. |
| No matches | Name the limiting filter and offer a useful next action. Distinguish incompatible plugs from occupied bays and an unreachable route. |
| Missing data or connection | Mark the value unavailable. Preserve inputs, offer retry and avoid presenting an unknown count as zero. |
| Validation | Associate the error with the field. Explain how to correct it. Keep the other fields intact. |
| Prediction or simulation | Label the source, horizon and uncertainty where the user makes a decision. Identify simulated availability and test payments. |
| Demo selection | Show the selected role, mask the filled password and wait for **Log in**. Keep real credentials out of examples and screenshots. |

## Review checklist

- [ ] Compare with the closest reference above. Inspect a narrow phone, the layout breakpoint and a desktop. Check zoom, long names, landscape crops and page overflow.
- [ ] Complete the task with keyboard controls. Check focus order, visible focus, announcements, touch targets and the return path. Aim for at least 4.5 to 1 contrast for body text and 3 to 1 for large text.
- [ ] Exercise loading, empty, error, success and disabled states that apply. Check the next action and whether navigation preserves user choices.
- [ ] For maps, compare pins with list results and verify the time window, connector and legend. For forecasts, verify units, coverage and data labels.
- [ ] Record routes, viewports, build mode and test results in the change description. Refresh the reference images after an intentional visual change. Capture empty forms without personal data, browser overlays or development controls.

## Browser checks

From `frontend/`, run the following in PowerShell with port 3000 free. Playwright starts the production build. Use the same flag for the build and the test runner.

```powershell
$env:PW_CHANNEL = "chrome"
$env:E2E_START_FRONTEND = "1"
$env:NEXT_PUBLIC_DEMO_LOGIN = "true"
npm run build
npx playwright test e2e/access.spec.ts
$env:NEXT_PUBLIC_DEMO_LOGIN = "false"
npm run build
npx playwright test e2e/access.spec.ts
```

[Access tests](../frontend/e2e/access.spec.ts) check the image, overflow, form labels, validation, progress and pilot visibility. The login request is intercepted to check explicit submission. [Onboarding tests](../frontend/e2e/onboarding.spec.ts) use the seeded API to check saved profiles and vehicle setup. Follow the [project checks](AGENTS.md#checks-before-handoff) for full workflow testing.

### Exhibition access

Use the shared access layout for both the sign-in page and /sandbox. The pale green role selector indicates a visitor session. Keep private username and password controls separate. Inside the sandbox, place the compact pine mode strip above the existing workspace. Keep Switch Role, Reset Demo and Exit visible at phone widths. Confirm resets and show the simulated charging speed beside the meter. Live pages omit this strip.

### Role dashboards

Use AppShell for the shared paper header, active desktop pills and mobile navigation. Operator and planner section buttons scroll within the page. Use DecisionBand for a current priority, a short explanation, scoped metrics and one action. Keep the booking disclosure in the shared footer and label forecast sources beside their data. Keep score assumptions in details and distinguish unavailable evidence from a measured zero.
