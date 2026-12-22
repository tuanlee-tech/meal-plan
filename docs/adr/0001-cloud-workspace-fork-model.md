# Store each Personal Workspace as a cloud-hosted fork of the System Template

Multi-user Phase 2 uses lightweight authentication with Cloudflare Pages Functions and D1 to persist each user's **Personal Workspace** as an independent fork of the versioned **System Template**, while unauthenticated visitors browse the **System Template** read-only and PWA offline read caching stays enabled. Because every workspace is an independent copy, updates to the **System Template** never overwrite user customizations and are brought in only through explicit selective import or restore actions.

## Considered Options

- **Local-only (IndexedDB + JSON export/import)**: zero backend cost, but no cross-device sync and high risk of losing customized menus and prices when browser storage is cleared.
- **Guest-first with bidirectional cloud sync**: convenient onboarding, but requires conflict resolution and merging guest edits into existing cloud accounts on day one.
- **Live-linked overrides on top of System Template**: reduces stored data, but breaks down once users create, rename, or delete **Food Items**, **Stores**, **Menu Plans**, and **Meals**.

## Consequences

- Requires authentication/session handling, D1 schema migrations, and strict per-user authorization on every workspace endpoint.
- Users who want newly published **System Template** content must trigger an explicit import or restore flow.
- Single-owner **Personal Workspaces** keep Phase 2 permissions simple while leaving room for sharing or household collaboration in Phase 3.
