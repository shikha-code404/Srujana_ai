# EVConnect exhibition rehearsal

## Entry points

The local rehearsal runs on [sandbox](http://localhost:3121/sandbox) and [team sign-in](http://localhost:3121/login). The intended hosted paths are [sandbox](https://evconnect-web.onrender.com/sandbox) and [team sign-in](https://evconnect-web.onrender.com/login). The hosted root was checked, but these changes have not been deployed. Do not print the QR until a fresh browser opens the role selector at the hosted address. From frontend, run `node scripts/sandbox-qr.mjs` to generate the 2400 px PNG and SVG in Exhibition. An optional first argument sets another URL.

## Local rehearsal

From frontend in PowerShell, build and start the exhibition web configuration. Restart after a build.

```powershell
$env:EXHIBITION_MODE="true"
$env:SANDBOX_ENABLED="true"
$env:SANDBOX_SESSION_TIMEOUT_MINUTES="30"
npm run build
npm start -- -p 3121
```

Choose Electric car and Lonavala food plaza. Reserve L1. Switch Role to Lonavala, inspect the schedule, start charging, wait a few seconds and complete charging. Confirm bay clear only once the vehicle leaves. Return to Electric car and My bookings for the bill. Choose Infrastructure planner to compare sites. The two station accounts manage Lonavala and Shivajinagar respectively. Other stations can be booked, with the owner controls providing check-in and completion.

Each tab keeps one fictional dataset in sessionStorage. A duplicated tab may start with a browser copy. Open an independent tab from the URL for a clean start. Exit, logout and confirmed reset clear storage. Timeout is based on activity, with polling excluded. Normal tab close discards data subject to browser session restoration. Temporary account details stay in this tab. The password is discarded. Use fictional identifiers.

The scenario uses real-clock IST dates, fictional pilot inventory, published vehicle data, two weeks of generated history for the two operator stations, lighter history elsewhere and extra demonstration bays. Rebuild the data exports with `python -m app.export_sandbox` from backend. No production export is required. Time advances at 60× during visitor charging. Early QR check-in is available throughout the two-hour booking horizon for demonstrations. Charging payments use a ₹75 credit and return any surplus.

Sandbox trip planning estimates distance locally and supports a single intermediate charging stop. It does not use street navigation or real-time traffic. Site ranking uses local demand, charger inventory and utilisation, with illustrative boundaries and growth series. Proposal comparison uses approximate 5 km distance and representative energy by connector. These figures are illustrative and should not be used for investment decisions. Map tiles may still require internet access. The live backend keeps its own routing, planning and billing implementations.

## Private live rollout

1. Keep the API and simulator private while staging. Verify the target database, backup and current Alembic revision. The upstream schedule and billing changes require migrations 0019 and 0020. Apply pending migrations with the normal release procedure. Never reset or reseed the live database for sandbox access.
2. Configure FastAPI with EXHIBITION_MODE=true and PUBLIC_REGISTRATION_ENABLED=true. Exhibition mode allows registration even on earlier deployments where the switch was false. Set matching, strong SIM_TOKEN values in the API and simulator, and configure JWT_SECRET, trusted CORS origins and existing database settings. Install simulator requirements for WebSocket header support. Restart the API and simulator together. Previously bundled mobile clients require a rebuild for stream tickets.
3. The local .exhibition-private/team.json contains **proposed** passwords. Keep it out of source control and shared folders. The project root may sync via OneDrive, so verify folder access before using these passwords. From backend, `python -m app.exhibition` creates a new file only if absent. On the trusted workstation using the intended database connection, `python -m app.exhibition --apply` updates matching seeded password hashes in a single transaction. Check the matching count and test the intended accounts. This command preserves IDs and relationships, skips missing accounts and revokes existing team tokens through credential binding. Never run it automatically on service startup.
4. Rebuild the web service with the values above and existing BACKEND_URL and NEXT_PUBLIC_WS_URL. Confirm that normal registration creates a driver, a non-demo account created on 19 December 2026 IST gets 403 on live booking, the old password fails, and a private owner, both operators and the planner can sign in. Verify a real live booking and WebSocket update using authorised test data. Independently confirm no sandbox change appears in live records before showing the QR.
5. The Render blueprint is a configuration template. Existing service settings must be checked before rollout. Nothing in this local build changes hosted credentials.

## Verification and rollback

From frontend set PW_CHANNEL=chrome and E2E_BASE_URL=http://localhost:3121. Run `npx playwright test e2e/access.spec.ts e2e/sandbox.spec.ts` and `node scripts/sandbox-load.mjs`. The load script requests the entry document and its linked scripts from 100 concurrent local clients. It excludes rendering, map tiles and hosted latency. The data test separately exercises 100 independent datasets, sampling each IST hour on 19 December 2026.

Disable exhibition by setting EXHIBITION_MODE=false on both services, PUBLIC_REGISTRATION_ENABLED=true on the API and SANDBOX_ENABLED=false on the web service. Rebuild web and restart API. Keep the rotated passwords and the updated simulator. To roll back a release, restrict public access first, restore the previous compatible web, API and simulator builds as a set, rotate JWT_SECRET to invalidate earlier tokens and verify access before reopening. Preserve the database and its history. Older builds lack these access controls and must remain private.

