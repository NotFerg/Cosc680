
# Authentication Error Handling

## 1. Overview

- User Story: User Login and Logout (#718)
- Task: Implement Authentication Error Handling (#2665)
- Branch: feature/auth-error-handling
- Dependency: Authentication Integration (MR !6)

This implementation provides consistent and safe authentication
error handling for ChowChurch. It distinguishes credential
failures, authentication service failures, and unexpected errors
while allowing users to retry login without refreshing the page.

## 2. Design Objectives

- Provide consistent feedback for invalid credentials.
- Avoid revealing whether an account exists.
- Distinguish authentication service failures from credential failures.
- Prevent internal error details from being displayed to users.
- Maintain an unauthenticated state after failed login attempts.
- Allow users to retry login after a failure.

## 3. Architecture

The implementation separates authentication error classification
from UI presentation.

    Login Form (App.jsx)
           |
           v
    Authentication Service (authService.js)
           |
           v
    Supabase Authentication SDK

Authentication state is managed independently through
AuthProvider and the existing session management module.

The login form does not directly establish an authenticated
state. Authentication state changes are handled through
Supabase authentication events.

## 4. Error Classification

Three application-level error codes are defined.

| Error Code | User-facing Message |
|---|---|
| INVALID_CREDENTIALS | Email or password is incorrect. Please try again. |
| SERVICE_UNAVAILABLE | Login service is temporarily unavailable. Please try again. |
| UNEXPECTED_ERROR | Sign-in could not be completed. Please try again. |

The AuthenticationError class provides structured errors.
Error messages are centrally managed through AUTH_ERROR_MESSAGES.

Unknown application error codes fall back to UNEXPECTED_ERROR.

### Credential and Account Failures

The following Supabase error codes are mapped to
INVALID_CREDENTIALS:

- invalid_credentials
- user_not_found
- email_not_confirmed
- phone_not_confirmed
- user_banned
- user_sso_managed

An HTTP 400 response without an error code is also treated
as a credential failure for compatibility.

### Authentication Service Failures

The following conditions are mapped to SERVICE_UNAVAILABLE:

- Supabase AuthRetryableFetchError
- HTTP server errors (5xx)
- HTTP 429 responses
- over_request_rate_limit
- request_timeout
- Missing authentication client
- Exceptions thrown during the authentication request

The implementation uses isAuthRetryableFetchError from
the installed Supabase SDK.

### Unexpected Errors

Unrecognised errors, invalid input types, and incomplete
authentication responses are mapped to UNEXPECTED_ERROR.

## 5. UI Behaviour

The login form:

- Clears previous error messages before a new login attempt.
- Disables the login button while a request is pending.
- Prevents repeated submissions during a pending request.
- Displays predefined messages instead of raw error details.
- Restores the login button when the request completes.
- Allows users to retry after authentication failures.

Successful authentication is reflected through AuthProvider.

## 6. Security Considerations

The application uses generic credential error messages to
reduce account enumeration through the login interface.

The UI reconstructs safe error messages from application
error codes instead of directly displaying arbitrary
exception messages.

The implementation does not intentionally log passwords,
access tokens, refresh tokens, or raw authentication errors.

These measures reduce application-level information
disclosure but do not prevent direct inspection of
Supabase API responses.

## 7. Automated Testing

Testing was conducted using Vitest, React Testing Library,
and jsdom.

| Test File | Passed |
|---|---:|
| authService.test.js | 28 |
| session.test.js | 30 |
| AuthProvider.test.jsx | 8 |
| App.test.jsx | 6 |
| App.integration.test.jsx | 4 |
| Total | 76 |

All 76 automated tests passed.

The implementation adds 33 tests compared with the
43-test baseline.

Test coverage includes:

- Credential error consistency.
- Authentication service failures.
- Unexpected errors and invalid input types.
- Supabase SDK retryable network errors.
- Account-specific error classification.
- Safe UI error messages.
- Authentication state after failed login.
- Pending request and login button behaviour.
- Successful retry after failure.
- Service and UI integration.

Integration tests use the real application service and
AuthProvider with a mocked Supabase client.

## 8. Manual Acceptance Testing

Test date: 27 November 2026.

| Test Case | Result |
|---|---|
| TC-01 Initial State | PASS |
| TC-02 Incorrect Password | PASS |
| TC-03 Non-existent Account | PASS |
| TC-04 Network Failure | PASS |
| TC-05 Recovery After Network Failure | PASS |
| TC-06 Session Recovery | PASS |
| TC-07 Information Disclosure | Pending final confirmation |

Network failure was simulated using browser DevTools
Offline mode after the login page had loaded.

The application displayed the expected service failure
message and allowed login after network connectivity
was restored.

The WebSocket token observed during development was
identified as a Vite HMR token through the local
WebSocket URL and vite-hmr protocol.

## 9. Production Build

- Vite version: 8.3.8
- Build result: PASS
- Build duration: 407 ms
- JavaScript bundle: 442.02 kB
- Gzip size: 126.16 kB
- Git whitespace check: PASS

## 10. Running Tests

From the frontend directory:

    npm ci
    npm test
    npm run build

## 11. Implementation Commits

- acd119a: Structured authentication error handling.
- 5db3aed: Safe login error feedback and retry handling.
- 475d83a: Supabase retryable and account-specific errors.
- 32979ae: Service and UI integration tests.

## 12. Dependencies and Limitations

This implementation depends on the unified authentication
service introduced by MR !6.

Logout and protected route access are separate tasks
and are outside the scope of this implementation.

The automated integration tests use mocked SDK responses
rather than a live Supabase service.

The manual security checks are limited to observed
application behaviour and do not constitute a
comprehensive security audit.

The merge request should target main after MR !6 has
been merged and branch compatibility has been verified.
