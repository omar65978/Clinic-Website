# Clarity Clinic - Patient Portal

The patient-facing side of a clinic system: find a doctor, book an appointment and follow
it, read prescriptions and manage a profile. Built with **React 19, TypeScript and Vite**.

**[Live demo](https://clinic-website-gilt-eight.vercel.app/)**

## Demo account

The deployed build runs on a built-in demo backend, so it works without any external
service. Sign in with **demo@clarity.clinic / demo1234**, or register a new account.

Demo data lives in the browser (localStorage), so bookings, cancellations and profile
edits persist per browser and reset when storage is cleared. `resetMockBackend()` in
`src/api/mockBackend.ts` restores the seed data.

## What it does

- Doctor directory and doctor detail pages.
- A booking flow with a confirmation step.
- My appointments and my prescriptions for a signed-in patient.
- Sign in and registration, both with validated forms.
- Profile page.
- Arabic and English with a right-to-left layout, switchable at runtime.
- Route-level code splitting, an error boundary and toast feedback for failed requests.

## Stack

React 19 · TypeScript · Vite · React Router 7 · TanStack Query · Axios · React Hook Form
with Zod · i18next (Arabic and English) · Zustand · Tailwind CSS v4 · react-hot-toast ·
react-error-boundary

## Running it

```bash
npm install
npm run dev              # http://localhost:5173
npm run build            # type-check and build to dist/
```

No configuration is needed: with `VITE_API_BASE_URL` unset the client answers every request
from `src/api/mockBackend.ts`. Set it to a real clinic API (see `.env.example`) to run
against that instead. Auth state is kept in a Zustand store with the token in `localStorage`.

## Routes

| Route | Page |
| --- | --- |
| `/` | Home |
| `/login`, `/register` | Sign in, registration |
| `/doctors`, `/doctors/:id` | Doctor list, doctor detail |
| `/booking`, `/booking/confirmation` | Booking form, confirmation |
| `/my-appointments` | The patient's appointments |
| `/my-prescriptions` | The patient's prescriptions |
| `/profile` | Profile |

Everything except home, sign-in and registration is behind the authenticated layout.

## Structure

| Path | What it holds |
| --- | --- |
| `src/pages/` | One folder per feature: auth, booking, doctors, appointments, prescriptions, profile |
| `src/api/` | Axios client, the API calls, and the demo backend (`mockBackend.ts`) |
| `src/schemas/` | Zod schemas for the forms |
| `src/store/` | Zustand auth store |
| `src/components/` | Shared layout and UI pieces |
| `public/locales/` | Arabic and English translation files |
