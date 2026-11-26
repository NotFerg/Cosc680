# Session Management

## 1. Overview

This document describes the session management implementation for ChowChurch (Task #2662).

The implementation provides a shared authentication state across React components using Supabase Authentication and React Context.

## 2. Architecture

The session management implementation separates authentication logic, React state management and UI presentation.

| File | Responsibility |
|---|---|
| `frontend/src/lib/supabase.js` | Shared Supabase client |
| `frontend/src/services/authService.js` | Email and password authentication |
| `frontend/src/lib/session.js` | Session validation, initialisation and event management |
| `frontend/src/auth/AuthProvider.jsx` | Shared React authentication context |
| `frontend/src/main.jsx` | Application-level provider registration |
| `frontend/src/App.jsx` | Authentication state presentation |

## 3. Authentication State

The application uses three authentication states:

| Status | Description |
|---|---|
| `loading` | The application is checking the existing session. |
| `authenticated` | A session has passed the client-side session checks. |
| `unauthenticated` | No usable session is available. |

The authentication context exposes three properties:

- `status`: Current authentication status.
- `session`: Current Supabase session or null.
- `user`: Current user information or null.

## 4. Usage

The AuthProvider is registered at the application root.

```jsx
<AuthProvider client={supabase}>
  <App />
</AuthProvider>
```

Components can access the shared authentication state through the useAuth hook.

```jsx
import { useAuth } from './auth/AuthProvider.jsx'

const { status, session, user } = useAuth()
```

The import path should be adjusted according to the component's location.

Protected components should check the authentication status before displaying protected information.

- During loading, protected information should not be displayed.
- Unauthenticated users should be directed to the login interface when accessing protected features.
- Authenticated users remain subject to the relevant authorisation checks.

Public features should remain accessible without authentication.

## 5. Session Lifecycle

The implementation supports:

- Session initialisation and recovery.
- Session validation.
- Authentication state updates following sign-in and sign-out events.
- Authentication state updates following token refresh events.
- Subscription cleanup.
- Race condition handling between session initialisation and authentication events.

Session persistence and token refresh are managed by the Supabase SDK.

## 6. Testing

Run automated tests from the frontend directory:

```bash
npm test
```

Run the production build:

```bash
npm run build
```

### Automated Test Results

| Test Suite | Passed |
|---|---:|
| Authentication | 4/4 |
| Session Management | 30/30 |
| AuthProvider | 8/8 |
| Total | 42/42 |

### Manual Integration Test Results

| Test Scenario | Result |
|---|---|
| Session recovery after page refresh | PASS |
| Session persistence after reopening the application tab | PASS |
| Missing session in a private browsing window | PASS |
| Successful login | PASS |
| Local session removal | PASS |
| Production build | PASS |

## 7. Security Considerations

- Use the existing shared Supabase client.
- Do not log access tokens or refresh tokens.
- Do not include authentication tokens in application URLs.
- Do not implement additional token storage unnecessarily.
- Client-side authentication state does not replace server-side authorisation or Supabase Row Level Security (RLS).

## 8. Limitations and Integration Dependencies

- Real token refresh and expired-session recovery require further integration testing.
- Protected route access and logout functionality are implemented as separate development tasks.
- Role-based authorisation is outside the scope of this implementation.
- The current welcome page is a temporary interface for session management verification.
- The implementation assumes a stable, shared Supabase client.

## 9. Development Information

- Task: #2662 — Implement Session Management
- User Story: #718 — User Login and Logout
- Branch: `feature/session-management`
- Test Framework: Vitest and React Testing Library
