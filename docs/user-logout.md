# User Logout

## 1. Overview

- User Story: User Login and Logout (#718)
- Task: Implement User Logout
- Branch: `feature/user-logout`
- Dependencies: Authentication Integration, Session Management, Authentication Error Handling and Protected Route Access

This implementation provides logout functionality using Supabase Auth and integrates it with the existing authentication state management and protected route architecture.

The implementation provides a shared logout mechanism that can be reused by authenticated customers and food truck operators.

## 2. Design Objectives

- Provide a logout action in the authenticated user interface.
- Invoke the Supabase sign-out operation through the authentication service.
- Clear application authentication state after successful logout.
- Prevent continued access to protected content after local session clearance.
- Redirect unauthenticated users to the login page.
- Prevent repeated logout submissions while a request is pending.
- Handle sign-out failures without falsely reporting successful logout.
- Avoid exposing sensitive internal error details.
- Preserve existing authentication and session management functionality.

## 3. Architecture

The logout implementation follows the existing separation of responsibilities between the user interface, authentication service, session management and route protection.

```text
AccountPage
    |
    handleLogout()
    |
    Authentication Service
    |
    signOut(client)
    |
    Supabase Auth SDK
    |
    SIGNED_OUT Event
    |
    Session Management
    |
    AuthProvider
    |
    ProtectedRoute
    |
    LoginPage
```

### Component Responsibilities

| File | Responsibility |
|---|---|
| `frontend/src/pages/AccountPage.jsx` | Provides the logout action and handles UI feedback |
| `frontend/src/services/authService.js` | Executes the Supabase sign-out operation and handles service errors |
| `frontend/src/lib/session.js` | Processes authentication events and session state |
| `frontend/src/auth/AuthProvider.jsx` | Provides shared authentication state |
| `frontend/src/auth/ProtectedRoute.jsx` | Prevents unauthenticated access to protected routes |
| `frontend/src/pages/LoginPage.jsx` | Provides the login interface following redirection |

The existing session management, AuthProvider and ProtectedRoute implementations remain unchanged.

## 4. Logout Service

The authentication service exposes the following interface:

```javascript
signOut(client)
```

The function accepts a Supabase client and returns a Promise that resolves without a value on successful completion.

The implementation invokes:

```javascript
await client.auth.signOut({
  scope: 'local',
});
```

The local scope was selected to target the current authentication session rather than intentionally terminating all independent user sessions.

Final agreement on the sign-out scope remains subject to team confirmation.

### Error Handling

The authentication service handles the following failure scenarios:

- Missing Supabase client.
- Missing sign-out method.
- Returned SDK errors.
- Exceptions thrown by the SDK.
- Incomplete or invalid SDK responses.

These failures are converted into an application-defined authentication error:

```text
SIGN_OUT_FAILED
```

The corresponding user-facing message is:

```text
Sign-out could not be completed. Please try again.
```

Raw SDK error details are not intentionally displayed in the application interface.

## 5. User Interface

The logout action is implemented in the authenticated AccountPage.

| UI State | Behaviour |
|---|---|
| Initial | Displays an enabled Log out button |
| Pending | Disables the button and displays Logging out… |
| Failure with active session | Displays safe error feedback and allows retry |
| Local session cleared | ProtectedRoute prevents continued access and redirects to login |

The implementation uses local React state to manage the pending operation and error feedback.

The user interface does not manually clear global authentication state or directly perform logout redirection.

## 6. Authentication State Management

The existing session management module processes the `SIGNED_OUT` authentication event.

Following local session clearance, the expected authentication state is:

| State Property | Before Logout | After Logout |
|---|---|---|
| `status` | authenticated | unauthenticated |
| `user` | User object | null |
| `session` | Session object | null |

ProtectedRoute responds to the updated authentication state and prevents continued rendering of protected content.

The user is redirected to `/login`.

## 7. Security Considerations

- Logout is performed through the shared authentication service.
- Repeated logout submissions are prevented while an operation is pending.
- The application relies on its existing authentication state management.
- Protected content is denied after local authentication state clearance.
- Raw internal authentication errors are not intentionally displayed.
- No additional authentication token storage is introduced.
- A failed remote request does not justify restoring an already-cleared local authentication session.

Frontend route protection does not replace server-side authentication or authorisation.

Previously issued access tokens may remain valid until expiration. Successful local logout does not establish immediate invalidation of every previously issued token.

## 8. Automated Testing

### 8.1 Authentication Service Unit Tests

File: `frontend/src/services/authService.test.js`

| ID | Test Scenario | Result |
|---|---|---|
| UT-01 | Calls Supabase signOut with local scope | PASS |
| UT-02 | Completes successfully when no error is returned | PASS |
| UT-03 | Handles returned SDK errors safely | PASS |
| UT-04 | Handles SDK exceptions safely | PASS |
| UT-05 | Handles a missing Supabase client | PASS |
| UT-06 | Handles a missing signOut method | PASS |
| UT-07 | Rejects an incomplete SDK response | PASS |

### 8.2 User Interface Unit Tests

File: `frontend/src/pages/AccountPage.test.jsx`

| ID | Test Scenario | Result |
|---|---|---|
| UI-01 | Displays the logout action | PASS |
| UI-02 | Calls the authentication service | PASS |
| UI-03 | Disables the logout button during a pending operation | PASS |
| UI-04 | Prevents repeated logout submissions | PASS |
| UI-05 | Displays safe feedback after failure | PASS |
| UI-06 | Restores the logout button after failure | PASS |
| UI-07 | Prevents disclosure of internal error details in the UI | PASS |
| UI-08 | Clears previous error feedback when retrying | PASS |

### 8.3 Integration Tests

File: `frontend/src/auth/Logout.integration.test.jsx`

The integration tests use the real application, authentication service, AuthProvider, session management and ProtectedRoute with a mocked Supabase client.

| ID | Test Scenario | Result |
|---|---|---|
| IT-01 | Clears authentication state after successful logout | PASS |
| IT-02 | Redirects the user to login after successful logout | PASS |
| IT-03 | Prevents access to protected content after logout | PASS |
| IT-04 | Preserves an active session when sign-out fails without clearing it | PASS |
| IT-05 | Handles SDK exceptions without falsely reporting successful logout | PASS |
| IT-06 | Allows successful logout after an initial failure | PASS |
| IT-07 | Denies protected access when remote sign-out fails but the local session is cleared | PASS |

The additional network failure integration test was introduced following an observation during manual acceptance testing.

### 8.4 Regression Testing

| Test Suite | Passed Tests |
|---|---:|
| Session Management | 30 |
| Authentication Service | 35 |
| AuthProvider | 8 |
| ProtectedRoute Unit Tests | 5 |
| ProtectedRoute Integration Tests | 7 |
| App Tests | 6 |
| App Integration Tests | 4 |
| AccountPage Logout Tests | 8 |
| Logout Integration Tests | 7 |
| **Total** | **110** |

- Existing regression tests: 88 passed.
- Newly introduced logout tests: 22 passed.
- Total automated tests: 110 passed, 0 failed.
- Production build: PASS.

## 9. Manual Acceptance Testing

Test date: 29 November 2026

Test environment: Local Vite application, Chrome Incognito and Supabase Auth.

| ID | Test Scenario | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| TC-01 | Logout Button Availability | Logout action is available to authenticated users | As expected | PASS |
| TC-02 | Successful Logout | Redirects to login and removes protected content | As expected | PASS |
| TC-03 | Protected Route Access After Logout | Prevents subsequent access to `/account` | As expected | PASS |
| TC-04 | Browser Back Navigation | Protected account content cannot be restored through browser history | As expected | PASS |
| TC-05 | Session Persistence After Logout | Previous session is not restored after refresh | As expected | PASS |
| TC-06 | Sign-out Network Failure | Handles failure without falsely reporting successful logout or restoring cleared authentication state | Remote request failed; local protected access was denied | PASS with limitations |
| TC-07 | Recovery After Network Failure | Normal logout works after connectivity is restored | As expected | PASS |
| TC-08 | Re-authentication After Logout | User can successfully log in again | As expected | PASS |

Manual acceptance testing result: seven passed and one passed with limitations.

## 10. Network Failure Observation

During TC-06, Chrome DevTools was configured to simulate an offline network environment.

The application initiated the following Supabase request:

```text
logout?scope=local
```

The network request failed with:

```text
ERR_INTERNET_DISCONNECTED
```

Despite the failed remote request, the application redirected the user to `/login`, and protected account content was no longer displayed.

After restoring network connectivity and refreshing the page, the previous authentication session was not restored. Direct access to `/account` continued to be denied.

The observation is consistent with local session clearance despite remote sign-out failure.

Server-side token revocation could not be confirmed.

The remote sign-out failure was not communicated to the user after redirection because the error feedback is currently associated with AccountPage.

An additional integration test was introduced to verify that protected access remains denied when an SDK error occurs together with a `SIGNED_OUT` event. This test validates application behaviour under a simulated condition rather than establishing the exact internal SDK event sequence.

## 11. Limitations and Future Work

- Final agreement on the local sign-out scope is required.
- The logout action is currently implemented in the temporary AccountPage.
- Future customer and operator interfaces should reuse the shared logout mechanism.
- Protected Route Access must be integrated before this dependent feature can be merged.
- Automated integration tests use a mocked Supabase client.
- Server-side token revocation during network failure has not been verified.
- Remote sign-out failure feedback is not retained after navigation to the login page.
- Previously issued JWT access tokens may remain valid until expiration.
- Behaviour across independent device sessions has not been tested.
- Logout functionality in the deployed Vercel environment remains to be verified.

## 12. Summary

User logout has been implemented using the existing authentication service, session management and protected route architecture.

The implementation provides logout functionality, pending-operation handling, safe error feedback, authentication state updates and protected route enforcement.

All 110 automated tests passed, including 22 newly introduced logout tests. Eight manual acceptance tests were completed, with seven passing and one passing with documented limitations.

The production build completed successfully.

Peer review, deployment verification and final merge approval remain subject to the team's development workflow.