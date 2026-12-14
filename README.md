# TaxDesk Clean

The canonical TaxDesk website prototype: a local-only React, TypeScript, and Vite app for fictional internal tax workflow tracking. It uses browser `localStorage` for records, accounts, and preferences, and IndexedDB for fictional demo attachment bytes. It has no server, cloud storage, real authentication, or external integrations.

> **Demo only. Do not enter real taxpayer information or select real taxpayer documents.** The sign-in and permissions are an interface demonstration, not security controls. This prototype is not suitable for production or real client data. It does not calculate taxes, prepare returns, or e-file.

## Run locally

Requires Node.js 20.19+ (Node 24 LTS recommended) and npm.

```sh
cd taxdesk-clean
npm install
npm run dev
```

Open <http://127.0.0.1:5174>. Vite is configured to use port 5174 and fail if that port is busy.

Run the local interaction checks and production build with:

```sh
npm test
npm run build
```

`npm run preview` serves the local production build for a final check. The GitHub Actions workflow in `.github/workflows/deploy.yml` builds and publishes the static app to the `Tax-Desk` GitHub Pages project site whenever changes are pushed to `main` (after Pages is configured to use GitHub Actions).

## GitHub Pages preview

This project is configured for <https://sujithsiddu249-create.github.io/Tax-Desk/>. In the repository, open **Settings → Pages → Build and deployment** and select **GitHub Actions** as the source. Push the project files to the repository root on `main`; the workflow installs dependencies, builds `dist`, and publishes it. Check the **Actions** tab for build or deployment errors. The deployed app remains a fictional-data prototype; it is not suitable for real taxpayer information.

## Demo access

The sign-in screen lists five fictional one-click profiles. There are no passwords:

| Role | Name | Demo email |
| --- | --- | --- |
| Admin | Alex Morgan | `alex.admin@example.test` |
| Staff | Jamie Lee | `staff1@example.test` |
| Staff | Taylor Reed | `staff2@example.test` |
| Staff | Casey Rivera | `staff3@example.test` |
| Staff | Jordan Kim | `staff4@example.test` |

Signing in persists in this browser until you choose **Sign out** from the profile menu. The Admin can change staff module/action settings, enable or disable profiles, and add or delete demo staff profiles. These checks are stored in browser data and can be bypassed; they do not provide secure authentication or authorization.

## Included workflows

- Dashboard application counts, overdue items, upcoming due dates, recent activity, and three configurable local SVG charts
- Customer create, edit, search, detail view, optional intake fields, and Previous Customers archive/restore
- Application search, status/year/staff/overdue filters, sorting, assignment, due date, priority, status, archive, delete-to-Trash, restore, and permanent delete
- Application checklist requested/received state, common requested-file categories, custom checklist entries, fictional attachments, notes, activity, and linked tasks
- Task create/edit, assignee and due filters, and completion state
- Staff demo profiles, module/action permissions, workflow status labels, CSV exports, and confirmed demo reset
- Profile menu, sign-out, and local read/unread sample notifications

Charts use small native SVG components; no charting library is required. Attachments are stored in browser IndexedDB and are linked to the application, customer, and checklist item. They are never uploaded or sent. Use fictional demo files only. Resetting demo data also clears local attachment bytes.

## Local data and limitations

- `taxdesk-clean-demo-v1` stores customers, applications, tasks, activity, staff profiles, workflow labels, and chart settings in localStorage.
- `taxdesk-clean-session-v1` stores the current demo profile selection in localStorage.
- IndexedDB database `taxdesk-clean-attachments` stores attachment bytes. Browser storage can be cleared or lost, and data does not sync to other staff or devices.
- The 30 sample customers and 40 applications use fictional names, `example.test` email addresses, and reserved `555-010x` phone values.
- The sample workflow statuses are editable demo defaults, not confirmed firm requirements.
- There is no real login, server-side permission enforcement, online presence, backups, tax preparation, e-filing, real email sending, or cloud storage. Do not deploy this prototype with taxpayer data.

## Project layout

```text
taxdesk-clean/
├── index.html
├── package.json
├── vite.config.ts
├── README.md
└── src/
    ├── App.tsx
    ├── App.test.tsx
    ├── attachmentStore.ts
    ├── data.ts
    ├── main.tsx
    ├── style.css
    └── types.ts
```

The surrounding workspace also contains an older local Express/SQLite prototype and its `data/taxdesk.sqlite` file. They are retained separately and are not used by this website. No desktop installer or deployment is produced by this project.
