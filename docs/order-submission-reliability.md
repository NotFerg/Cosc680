# Order Submission Error Handling and Reliability

## 1. Purpose

This document describes how the frontend handles rejected orders, unexpected server failures, network interruptions and uncertain outcomes during pickup order submission.

The main objective is to prevent false success confirmations and avoid incorrectly informing customers that a potentially accepted order has failed.

## 2. Submission Outcomes

The `submitPickupOrder()` service returns one of three outcomes:

| Outcome | Condition | Expected UI Behaviour |
|---|---|---|
| `success` | HTTP 201 with a valid order ID and received status | Display order confirmation |
| `rejected` | Known rejection response or missing access token | Display an appropriate error message |
| `unknown` | Server error, network interruption, timeout or invalid confirmation response | Display an unknown status warning |

## 3. Response Classification

| Scenario | Outcome |
|---|---|
| Valid HTTP 201 response | Success |
| HTTP 400, 401, 403, 404 or 409 | Rejected |
| HTTP 500, 502, 503 or 504 | Unknown |
| Network interruption | Unknown |
| Request timeout | Unknown |
| Invalid or unreadable HTTP 201 response | Unknown |
| Missing access token | Rejected without sending a request |
| Other unclassified HTTP responses | Unknown |

The rejection classification is based on the current order submission API contract.

## 4. Uncertain Outcomes

An order may be successfully persisted in the database even if the response is lost before reaching the customer.

The frontend applies a 15-second request timeout. Aborting the frontend request does not guarantee that backend processing or database operations have been cancelled.

When the submission outcome cannot be determined, the following message is displayed by the feedback component:

> We couldn't confirm whether your order was received. Your order may have been accepted. Please check before submitting another order.

The submission service does not automatically retry failed or uncertain requests.

## 5. Frontend Integration Requirements

The order submission page must:

- Call `submitPickupOrder()` with the order data and authenticated customer's access token.
- Display `OrderSubmissionFeedback` for rejected and unknown outcomes.
- Navigate to the order confirmation page only when the outcome is `success`.
- Preserve cart information when the outcome is rejected or unknown.
- Prevent duplicate submissions while a request is in progress.
- Avoid automatic resubmission when the outcome is unknown.

## 6. Automated Verification

### Service Tests

File: `frontend/src/services/orderService.test.js`

18 tests passed, covering successful responses, known rejections, unexpected server responses, network failures, simulated timeout exceptions, invalid confirmation responses and missing authentication tokens.

### Component Tests

File: `frontend/src/components/OrderSubmissionFeedback.test.jsx`

4 tests passed, covering rejected feedback, unknown outcome warnings and the absence of error feedback for successful or initial states.

## 7. Remaining Integration Verification

The service and feedback component have been implemented and tested independently.

The following scenarios must be verified after integration with the customer order submission page:

- Rejected orders display appropriate feedback.
- Network interruptions display an unknown outcome warning.
- A lost response after successful database persistence does not produce a definite failure message.
- Rejected and unknown outcomes do not trigger success confirmation.
- The request timeout works during an actual delayed response.

These scenarios will be included in story-level integration and order reliability testing.

## 8. Scope and Limitations

The current implementation does not include automatic order recovery, idempotency keys or guaranteed duplicate-order prevention following an uncertain outcome.

These mechanisms are outside the current task scope. Customers are warned to check the submission status before submitting another order.
