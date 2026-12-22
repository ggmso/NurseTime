# NurseTime

A mobile-first web application for managing rotating nursing shifts and shift exchanges, integrated with Google Calendar.

NurseTime was developed to simplify a practical scheduling workflow: maintaining a monthly roster, recording shift changes and keeping track of exchanges without repeatedly copying calendar events or maintaining a separate manual history.

## Mobile preview

These dark-mode screenshots use a fictional March 2027 roster, two sample exchanges and illustrative pay settings. They were rendered locally from the repository interface with Google services disconnected.

| Monthly roster | Shift exchanges | Hours summary |
| --- | --- | --- |
| ![Monthly roster with single and combined shifts](docs/screenshots/cal.png) | ![Two exchanges with different registration states](docs/screenshots/swap.png) | ![Monthly totals and day and night hours](docs/screenshots/stats.png) |

<details>
<summary>Estimated pay and theme settings</summary>

<p>
  <img src="docs/screenshots/pay.png" width="300" alt="Fictional April gross pay estimate with March supplements">
  <img src="docs/screenshots/prefs.png" width="300" alt="Dark mode and customizable shift colors">
</p>

</details>

## Features

- Monthly calendar view with morning (M), afternoon (T), night (N) and combined shifts (MT, TN).
- Editable shift hours and colors, including overnight shifts.
- Google Calendar synchronization for creating, updating and removing roster events.
- Shift exchanges, including pending exchanges, multi-person records, notes and restoration of previous roster entries where possible.
- Exchange history and a checkbox to track whether an exchange has been recorded on the official roster.
- Photo-based roster import with automatic detection and manual selection fallback.
- Configurable shift-hour totals and estimated gross pay supplements.
- Mobile-oriented Portuguese-language interface, with configurable appearance and cloud-stored preferences.

## Architecture

```mermaid
flowchart LR
    UI["Mobile web interface<br/>HTML, CSS, JavaScript"] -->|google.script.run| GAS["Google Apps Script"]
    GAS -->|Calendar API v3| GC["Owned Google Calendar"]
    GAS --> PS["User Properties<br/>Preferences and exchange records"]
    OCR["Roster photo<br/>Client-side image processing"] --> UI
```

The backend validates roster changes, uses event versions to detect concurrent modifications, and checks synchronization results. Calendar operations can partially succeed if a request is interrupted; users are prompted to review their roster before retrying.

## Repository layout

| Path | Purpose |
| --- | --- |
| `src/Code.gs` | Google Apps Script backend |
| `src/Turnos.html` | Web interface, client logic, and roster-image processing |
| `src/appsscript.json` | Example Apps Script manifest with the advanced Calendar service enabled |

## Setup for development

Use a separate Google account or disposable calendar with fictitious shifts when testing. The backend requires exactly one calendar named `TURNOS` that is owned by the account running the app; do not point experiments at a real working roster.

1. Create a Google Apps Script project.
2. Copy the contents of `src/Code.gs` and `src/Turnos.html` into a script file and an HTML file named `Turnos`, respectively.
3. Enable the advanced Google Calendar service (v3) and configure the project for the Europe/Lisbon time zone and V8 runtime, or use the provided manifest.
4. Create an owned test calendar named `TURNOS` in the test account.
5. Run `testarLigacao()` to check the calendar connection. This function reads calendar metadata without creating or changing events.
6. Use Apps Script's test deployment for development. For deployment, choose the execution identity of the accessing user, and restrict access to the intended authorized users. Never allow anonymous access to a calendar-management deployment.

The application calls Apps Script server functions; opening the HTML file directly in a browser is not a full integration test.

Official documentation: [Apps Script web apps](https://developers.google.com/apps-script/guides/web) · [Advanced Calendar service](https://developers.google.com/apps-script/advanced/calendar).

## Privacy and limitations

This is a repository snapshot based on NurseTime 2.3.4, not a connection to an existing live deployment. No real roster data, configured employee numbers, user accounts, live deployment URLs, or saved swap records are included. The default salary parameters in this repository are fictitious examples and must be replaced with individually verified settings. Estimated pay is informational, not an authoritative payroll calculation.

Imported schedules may contain private information. Use fictitious data in screenshots, examples and testing, and verify any automated recognition before saving. Keep access credentials, deployment configuration and real calendar exports outside version control.

## Verification

Run `node scripts/check-syntax.cjs` from the repository root to check the Apps Script source and the JavaScript embedded in the HTML without accessing Google Calendar.

The backend and the JavaScript embedded in the HTML passed a local JavaScript syntax check. A local Chromium preview at 414 × 900 pixels covered the roster, exchange history, monthly summary, pay estimate and preferences. The sample roster contained 15 entries totaling 142 hours, split into 82 daytime and 60 nighttime hours. End-to-end testing against Google Apps Script and a test calendar is still required for this repository snapshot.

## Status

Personal project, version 2.3.4. Not an official hospital scheduling or payroll system.
