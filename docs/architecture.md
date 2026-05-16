\# Architectural Guidelines \& Directory Structure



\## Recommended `apps/web/src/` Architecture

When creating new features, enforce this directory layout inside `apps/web/src/`:



```text

src/

├── app/                  # Next.js App Router (Pages, Layouts, Server Actions)

│   ├── (auth)/           # Authentication route group (Login, Forgot Password)

│   ├── dashboard/        # Main admin portal dashboard

│   ├── verify/           # Public route for QR code validation: /verify/\[id]

│   └── api/              # Route handlers for webhooks or external integrations

├── components/           # Reusable UI Elements

│   ├── ui/               # Atomic primitives (Buttons, Inputs, Modals via Radix/Shadcn)

│   ├── features/         # Feature-specific components (CertificatePreview, FileVault)

│   └── layout/           # Shared layouts (Sidebar, Navbar, Footer)

├── hooks/                # Custom React client hooks

├── lib/                  # Shared utilities and initializations (db, storage, crypto)

├── services/             # API data fetching layer or direct DB queries (Server-side)

└── types/                # Global TypeScript type definitions and interfaces

