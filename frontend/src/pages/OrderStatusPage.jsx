import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "../auth/AuthProvider.jsx";
import OrderTimeline from "../components/OrderTimeline.jsx";
import useAutoRefresh from "../hooks/useAutoRefresh.js";

const statusLabels = new Map([
  ["received", "Received"],
  ["preparing", "Preparing"],
  ["ready_for_pickup", "Ready for Pickup"],
  ["collected", "Collected"],
]);

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

const refreshIntervalMs = 10_000;
const requestTimeoutMs = 10_000;
const unavailableMessage =
  "We couldn't load the order status. Please try again.";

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
  const [responseState, setResponseState] = useState(null);
  //Display information belonging to current session
  const result = responseState?.token === token ? responseState.result : null;
  // Check if request is underway
  const isLoading = result === null || responseState.attempt !== attempt;

  useEffect(() => {
    const controller = new AbortController();

    function show(result) {
      setResponseState((previous) => {
        //Retain info from same session
        const last = previous?.token === token ? previous.result : null;

        // Keep previous order if a temporary refresh fails
        if (result.retryable && last?.label) {
          return {
            token,
            attempt,
            result: {
              ...last,
              error: "Couldn't refresh. Status may be outdated",
            },
          };
        }
        //Otherwise display the latest response
        return { token, attempt, result };
      });
    }
    const timeout = setTimeout(() => {
      controller.abort();
      show({ error: unavailableMessage, retryable: true });
    }, requestTimeoutMs);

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
          if (!label || order.orderId !== orderId.toLowerCase()) {
            if (!controller.signal.aborted) {
              show({ error: unavailableMessage });
            }
            return;
          }

          next = {
            label,
            status: order.status,
            orderId: order.orderId,
            estimatedPickupAt: order.estimatedPickupAt,
            timestamps: order.timestamps,
          };
        }

        if (!controller.signal.aborted) show(next);
      } catch {
        if (!controller.signal.aborted)
          show({ error: unavailableMessage, retryable: true });
      } finally {
        clearTimeout(timeout);
      }
    }

    load();
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [orderId, token, attempt]);

  //keeping refresh function stable between functions
  const refresh = useCallback(() => {
    setAttempt((previous) => previous + 1);
  }, []);

  //Stop refresh on completed orders
  const shouldPoll = result?.status
    ? result.status !== "collected"
    : result?.retryable === true;

  useAutoRefresh(refresh, refreshIntervalMs, !isLoading && shouldPoll);

  return (
    <div className='container pt-5 px-4 d-flex flex-column order-status'>
      <h1 className='bagel-fat-one-regular mb-4'>Order Status</h1>

      {result === null && <p role='status'>Checking order status…</p>}
      {result?.error && <p role='alert'>{result.error}</p>}
      {result?.label && (
        <>
          <div className='mb-4'>
            <p className='albert-sans-300 mb-0'>Order Number:</p>

            <p className='albert-sans-400 text-break mb-2'>{result.orderId}</p>

            <p className='albert-sans-300 mb-0'>Estimated Pickup Time:</p>

            <p className='albert-sans-400'>
              {result.estimatedPickupAt
                ? new Date(result.estimatedPickupAt).toLocaleTimeString(
                    "en-NZ",
                    {
                      hour: "numeric",
                      minute: "2-digit",
                      hour12: true,
                      timeZone: "Pacific/Auckland",
                    },
                  )
                : "Unavailable"}
            </p>
          </div>

          <div className='mt-auto' role='status'>
            <OrderTimeline
              status={result.status}
              stages={[...statusLabels]}
              timestamps={result.timestamps}
            />
          </div>
        </>
      )}

      <button
        className='btn chow-button'
        type='button'
        onClick={refresh}
        disabled={isLoading}
      >
        Refresh status
      </button>

      <p className='mt-3 albert-sans-300'>
        <Link to='/account'>Back to my account</Link>
      </p>
    </div>
  );
}
