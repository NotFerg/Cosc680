import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "../auth/AuthProvider.jsx";
import logo from "../assets/logo.png";
import { formatPrice } from "../cart/orderPricing.js";

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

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
          },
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
            vendorName: order.vendorName,
            pickupAddress: order.pickupAddress,
            estimatedPickupAt: order.estimatedPickupAt,
            totalCents: order.totalCents,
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
        <h1 className='bagel-fat-one-regular'>Order confirmation</h1>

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
    <div className='container py-4'>
      <h1 className='bagel-fat-one-regular mb-2'>Thank You!</h1>
      <img
        src={logo}
        alt='ChowChurch'
        width={140}
        className='d-block mx-auto mb-4'
      />
      <p className='albert-sans-300'>Order Number:</p>
      <p className='albert-sans-400'>{result.orderId}</p>
      <p className='albert-sans-300'>Estimated Pickup Time:</p>
      <p className='albert-sans-400'>
        {" "}
        {result.estimatedPickupAt
          ? new Date(result.estimatedPickupAt).toLocaleTimeString("en-NZ", {
              hour: "numeric",
              minute: "2-digit",
              hour12: true,
              timeZone: "Pacific/Auckland",
            })
          : "Unavailable"}
      </p>
      <p className='albert-sans-300'>
        {result.vendorName ?? "Vendor unavailable"}
      </p>
      <p className='albert-sans-400'>
        {result.pickupAddress ?? "Address unavailable"}
      </p>
      <p className='albert-sans-300'>Total</p>
      <p className='albert-sans-400'>
        {Number.isSafeInteger(result.totalCents) && result.totalCents >= 0
          ? `${formatPrice(result.totalCents)} NZD`
          : "Unavailable"}
      </p>
      <div className='mb-5'>
        <Link
          to={`/orders/${result.orderId}`}
          className='btn btn-lg chow-button me-5'
        >
          Track Order
        </Link>
        <Link to={`/vendors`} className='btn btn-lg chow-button'>
          Contiue Browsing
        </Link>
      </div>

      <div className='alert alert-info'>
        <h2 className='h5'>Payment at pickup</h2>

        <p>
          Please pay in person when you collect your order from the food truck.
        </p>

        <p className='mb-0'>No online payment is required.</p>
      </div>
    </div>
  );
}
