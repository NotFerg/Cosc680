# Protected Route Access

## 1. Overview

- User Story: User Login and Logout (#718)
- Task: Implement Protected Route Access
- Branch: `feature/protected-route`
- Dependencies: Authentication Integration, Session Management and Authentication Error Handling

This implementation introduces frontend routing and authentication-based route protection for ChowChurch.

It prevents unauthenticated users from accessing protected pages while allowing public pages to remain accessible without authentication.

The implementation reuses the existing authentication context and session management logic without introducing additional session storage or authentication mechanisms.

## 2. Design Objectives

- Allow unauthenticated users to access public pages.
- Prevent unauthenticated users from accessing protected pages.
- Prevent protected content from being rendered while the application is restoring an existing session.
- Redirect unauthenticated users to the login page.
- Allow authenticated users to access protected pages.
- Respond to authentication state changes.
- Deny access when the authentication status is unknown.
- Preserve existing authentication and error handling functionality.
- Provide a reusable route protection mechanism for future development.

## 3. Architecture

React Router is introduced to manage frontend navigation using declarative routing.

The existing AuthProvider remains responsible for providing the shared authentication state.

The application structure is organised as follows:

```text
BrowserRouter
    |
    AuthProvider
        |
        App / Routes
            |
            +-- / (LandingPage)
            |
            +-- /home (HomePage)
            |
            +-- /login (LoginPage)
            |
            +-- ProtectedRoute
                    |
                    +-- /account (AccountPage)
```

### Component Responsibilities

| File | Responsibility |
|---|---|
| `frontend/src/main.jsx` | Registers BrowserRouter and AuthProvider |
| `frontend/src/App.jsx` | Defines application routes |
| `frontend/src/auth/ProtectedRoute.jsx` | Controls access to protected routes |
| `frontend/src/auth/AuthProvider.jsx` | Provides shared authentication state |
| `frontend/src/lib/session.js` | Manages session initialisation and authentication events |
| `frontend/src/services/authService.js` | Handles email and password authentication |
| `frontend/src/pages/LandingPage.jsx` | Welcomes visitors and provides sign-in, registration and guest access |
| `frontend/src/pages/HomePage.jsx` | Links to the public vendor directory and map |
| `frontend/src/pages/LoginPage.jsx` | Provides the existing login form and error handling |
| `frontend/src/pages/AccountPage.jsx` | Provides a temporary protected account page |

The existing authentication service, session management module and AuthProvider remain unchanged.

## 4. Route Definitions

| Route | Component | Access Requirement |
|---|---|---|
| `/` | LandingPage | Public |
| `/home` | HomePage | Public |
| `/login` | LoginPage | Public |
| `/account` | AccountPage | Authentication required |
| `*` | Navigate | Redirects to the landing page |

Authenticated users accessing `/login` are redirected to `/account`.

Guests can follow Continue as Guest from `/` to `/home` without signing in.

## 5. Protected Route Behaviour

ProtectedRoute obtains the current authentication status through the existing `useAuth()` hook.

| Authentication Status | Behaviour |
|---|---|
| `loading` | Displays a session-checking message without rendering protected content |
| `authenticated` | Renders the matching protected child route |
| `unauthenticated` | Redirects the user to `/login` |
| Unknown or undefined | Denies access and redirects to `/login` |

The implementation follows a fail-closed approach. Protected content is rendered only when the authentication status is explicitly `authenticated`.

React Router's `Navigate` component performs redirection, while `Outlet` renders the matching protected child route.

The `replace` option is used during redirection to replace the current browser history entry.

## 6. Usage

Protected routes can be registered as nested routes under the ProtectedRoute component.

```jsx
<Route element={<ProtectedRoute />}>
  <Route path="/account" element={<AccountPage />} />
</Route>
```

Future authenticated pages can reuse this component without duplicating authentication checks.

Public routes must be registered outside ProtectedRoute.

## 7. Authentication Integration

The implementation relies on the existing session management module to initialise authentication state and respond to Supabase authentication events.

During session initialisation, ProtectedRoute prevents the account page from being rendered.

After successful login, the authentication state changes to `authenticated` and LoginPage redirects the user to `/account`.

When the application receives a `SIGNED_OUT` event, the authentication state becomes `unauthenticated`. ProtectedRoute then prevents continued access and redirects the user to `/login`.

The logout operation itself is implemented separately.

## 8. Security Considerations

- Protected content is not rendered during session initialisation.
- Unauthenticated and unknown authentication states are denied access.
- Authentication state is obtained from the existing AuthProvider.
- No additional authentication tokens or session storage mechanisms are introduced.
- Existing authentication error handling is preserved.
- ProtectedRoute provides frontend navigation and rendering control only.

Frontend route protection is not a trusted server-side security boundary. Backend APIs must independently validate authentication credentials and enforce resource-level authorisation.

## 9. Automated Testing

### 9.1 Unit Tests

File: `frontend/src/auth/ProtectedRoute.test.jsx`

The unit tests use a mocked `useAuth()` hook and MemoryRouter to isolate the ProtectedRoute component.

| ID | Test Scenario | Result |
|---|---|---|
| UT-01 | Displays a loading message during session checking | PASS |
| UT-02 | Redirects unauthenticated users to login | PASS |
| UT-03 | Renders protected content for authenticated users | PASS |
| UT-04 | Denies access for an unknown authentication status | PASS |
| UT-05 | Denies access for an undefined authentication status | PASS |

### 9.2 Integration Tests

File: `frontend/src/auth/ProtectedRoute.integration.test.jsx`

The integration tests use the real App, AuthProvider, session management module and ProtectedRoute with a mocked Supabase client.

| ID | Test Scenario | Result |
|---|---|---|
| IT-01 | Allows unauthenticated access to the public home page | PASS |
| IT-02 | Redirects unauthenticated users from a protected URL | PASS |
| IT-03 | Allows authenticated access to a protected URL | PASS |
| IT-04 | Prevents protected content from being displayed during session restoration | PASS |
| IT-05 | Denies access when the supplied session has expired | PASS |
| IT-06 | Redirects authenticated users from login to their account | PASS |
| IT-07 | Denies continued access after a signed-out event | PASS |

### 9.3 Regression Testing

The existing App and authentication integration tests were updated to provide MemoryRouter context.

The original test scenarios and assertions were preserved.

| Test Suite | Passed Tests |
|---|---:|
| Session Management | 30 |
| Authentication Service | 28 |
| AuthProvider | 8 |
| App | 6 |
| App Integration | 4 |
| ProtectedRoute Unit Tests | 5 |
| ProtectedRoute Integration Tests | 7 |
| **Total** | **88** |

Automated test result: **88 passed, 0 failed.**

Production build: **PASS.**

## 10. Manual Acceptance Testing

Test date: 29 November 2026

Test environment: Local Vite development application using Supabase authentication.

| ID | Test Scenario | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| TC-01 | Public Route Access | Public home page remains accessible without authentication | As expected | PASS |
| TC-02 | Unauthenticated Protected Route Access | Redirects from `/account` to `/login` | As expected | PASS |
| TC-03 | Access After Successful Login | Redirects to `/account` and displays the authenticated page | As expected | PASS |
| TC-04 | Protected Route Refresh | Restores the session and maintains access to `/account` | As expected | PASS |
| TC-05 | Authenticated Direct URL Access | Allows direct access to `/account` | As expected | PASS |
| TC-06 | Authenticated User Accessing Login | Redirects from `/login` to `/account` | As expected | PASS |
| TC-07 | Session Removal | Redirects to `/login` after local session removal and page refresh | As expected | PASS |
| TC-08 | Invalid Route | Redirects an unknown URL to the home page | As expected | PASS |

Manual acceptance test result: **8 passed, 0 failed.**

## 11. Dependencies

React Router version 8.5.3 was introduced as a frontend dependency.

The package manifest and package lock file were updated.

The npm dependency audit performed during installation reported no known vulnerabilities.

## 12. Limitations and Future Work

- ProtectedRoute provides client-side access control and does not replace backend authentication or authorisation.
- Customer and vendor role-based access control is outside the scope of this implementation.
- The public home page provides links to the map and vendor directory.
- The final route structure remains subject to team agreement and future feature development.
- The current implementation redirects successful login attempts to `/account` rather than restoring an arbitrary originally requested route.
- Automated integration tests use a mocked Supabase client.
- Local session removal testing does not demonstrate server-side token revocation.
- The expired-session test verifies handling of an expired session supplied by the mocked client, rather than the complete real-world token refresh lifecycle.
- Direct URL access and page refresh behaviour must also be verified in the deployed Vercel environment.
- User Logout is implemented as a separate development task.

## 13. Summary

Protected route access has been implemented and integrated with the existing authentication and session management architecture.

The implementation introduces reusable frontend route protection while preserving existing authentication functionality.

All 88 automated tests and eight manual acceptance tests passed. The production build also completed successfully.

Code review, deployment verification and merge approval remain subject to the team's development workflow.