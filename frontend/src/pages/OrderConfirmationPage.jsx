import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "../auth/AuthProvider.jsx";

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "")
  .replace(/\/$/, "");

const ACCEPTED_STATUSES = new Set([
  "received",
  "preparing",
  "ready_for_pickup",
  "collected",
]);

export function OrderConfirmationPage() {
  const { orderId } = useParams();
  const { session } = useAuth();

  return (
    <OrderConfirmationDetails
      key={`${session.user.id}/${orderId}`}
      orderId={orderId}
      token={session.access_token}
    />
  );
}

function OrderConfirmationDetails({ orderId, token }) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function verifyOrder() {
      try {
        const response = await fetch(
          `${apiBase}/api/orders/${encodeURIComponent(orderId)}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            cache: "no-store",
            signal: controller.signal,
          }
        );

        let next;

        if (response.status === 403 || response.status === 404) {
          next = {
            error: "We couldn't find that order.",
          };
        } else if (response.status === 401) {
          next = {
            error: "Your session could not be verified. Please sign in again.",
          };
        } else {
          if (!response.ok) {
            throw new Error("Order verification failed");
          }

          const order = await response.json();

          if (
            order.orderId !== orderId ||
            !ACCEPTED_STATUSES.has(order.status)
          ) {
            throw new Error("Invalid order response");
          }

          next = {
            orderId: order.orderId,
          };
        }

        if (!controller.signal.aborted) {
          setResult(next);
        }
      } catch {
        if (!controller.signal.aborted) {
          setResult({
            error:
              "We couldn't verify your order details. " +
              "Please try again. Do not submit another order.",
          });
        }
      }
    }

    verifyOrder();

    return () => controller.abort();
  }, [orderId, token, attempt]);

  function retryVerification() {
    setResult(null);
    setAttempt((previous) => previous + 1);
  }

  if (result === null) {
    return (
      <main className='container py-4'>
        <h1>Order confirmation</h1>
        <p role='status'>Verifying your order...</p>
      </main>
    );
  }

  if (result.error) {
    return (
      <main className='container py-4'>
        <h1>Order confirmation</h1>

        <div className='alert alert-warning' role='alert'>
          {result.error}
        </div>

        <button
          type='button'
          className='btn btn-primary'
          onClick={retryVerification}
        >
          Retry verification
        </button>
      </main>
    );
  }

  return (
    <main className='container py-4'>
      <h1 className='text-success'>
        Order received!
      </h1>

      <p>
        Your pickup order has been successfully placed.
      </p>

      <div className='card mb-3'>
        <div className='card-body'>
          <h2 className='h5'>Order reference</h2>

          <p className='fw-semibold text-break mb-0'>
            {result.orderId}
          </p>
        </div>
      </div>

      <div className='alert alert-info'>
        <h2 className='h5'>Payment at pickup</h2>

        <p>
          Please pay in person when you collect your
          order from the food truck.
        </p>

        <p className='mb-0'>
          No online payment is required.
        </p>
      </div>

      <div className='d-flex flex-wrap gap-2'>
        <Link
          to={`/orders/${result.orderId}`}
          className='btn btn-primary'
        >
          View order status
        </Link>

        <Link
          to='/vendors'
          className='btn btn-outline-primary'
        >
          Continue browsing
        </Link>
      </div>
    </main>
  );
}
