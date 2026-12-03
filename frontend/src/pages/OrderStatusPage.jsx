import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "../auth/AuthProvider.jsx";

const statusLabels = new Map([
  ["received", "Received"],
  ["preparing", "Preparing"],
  ["ready_for_pickup", "Ready for pickup"],
  ["collected", "Collected"],
]);

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

export function OrderStatusPage() {
  const { orderId } = useParams();
  const { session } = useAuth();

  return (
    <OrderDetails
      key={`${session.user.id}/${orderId}`}
      orderId={orderId}
      token={session.access_token}
    />
  );
}

function OrderDetails({ orderId, token }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(
          `${apiBase}/api/orders/${encodeURIComponent(orderId)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
            signal: controller.signal,
          },
        );

        let next;

        if (response.status === 403 || response.status === 404) {
          next = { error: "We couldn't find that order." };
        } else if (response.status === 401) {
          next = {
            error: "Your session could not be verified. Please sign in again.",
          };
        } else {
          if (!response.ok) throw new Error("Order lookup failed");

          const order = await response.json();
          const label = statusLabels.get(order.status);
          if (!label) throw new Error("Unknown order status");

          next = { label };
        }

        if (!controller.signal.aborted) setResult(next);
      } catch {
        if (!controller.signal.aborted) {
          setResult({
            error: "We couldn't load the order status. Please try again.",
          });
        }
      }
    }

    load();
    return () => controller.abort();
  }, [orderId, token, attempt]);

  function refresh() {
    setResult(null);
    setAttempt((previous) => previous + 1);
  }

  return (
    <main className='container py-4'>
      <h1>Pickup order status</h1>

      {result === null && <p role='status'>Checking order status…</p>}
      {result?.error && <p role='alert'>{result.error}</p>}
      {result?.label && (
        <p role='status'>
          Current stage: <strong>{result.label}</strong>
        </p>
      )}

      <button
        className='btn btn-primary'
        type='button'
        onClick={refresh}
        disabled={result === null}
      >
        Refresh status
      </button>

      <p className='mt-3'>
        <Link to='/account'>Back to my account</Link>
      </p>
    </main>
  );
}
