import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";

import { useAuth } from "../auth/AuthProvider.jsx";
import { supabase } from "../lib/supabase.js";
import {
  AuthenticationError,
  signOut,
  updateProfile,
} from "../services/authService.js";
import {
  fetchOrderHistory,
  OrderHistoryError,
} from "../services/orderService.js";

const dateFormatter = new Intl.DateTimeFormat("en-NZ", {
  day: "numeric",
  month: "numeric",
  year: "numeric",
});

function splitName(displayName = "") {
  const [first = "", ...rest] = displayName.trim().split(/\s+/);
  return { firstName: first, lastName: rest.join(" ") };
}

function ProfileField({ id, label, value, type = "text", onChange, ...rest }) {
  return (
    <div>
      <label htmlFor={id} className='visually-hidden'>
        {label}
      </label>
      <input
        id={id}
        type={type}
        className='profile__pill albert-sans-300'
        placeholder={label}
        value={value ?? ""}
        onChange={onChange}
        readOnly={!onChange}
        {...rest}
      />
    </div>
  );
}

const EMPTY_STATUS = { kind: "", text: "" };
const PHONE_ERROR_CODES = new Set(["PHONE_REQUIRED", "PHONE_INVALID"]);

function DetailsForm({ saved, email }) {
  const [draft, setDraft] = useState(saved);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState(EMPTY_STATUS);

  const isDirty = Object.keys(saved).some(
    (key) => draft[key].trim() !== saved[key],
  );

  function edit(key) {
    return (event) => {
      setDraft((current) => ({ ...current, [key]: event.target.value }));
      setStatus(EMPTY_STATUS);
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSaving || !isDirty) return;

    setIsSaving(true);
    setStatus(EMPTY_STATUS);

    try {
      await updateProfile(supabase, {
        displayName: `${draft.firstName.trim()} ${draft.lastName.trim()}`,
        phone: draft.phone,
      });
      setStatus({ kind: "status", text: "Details saved." });
    } catch (error) {
      const safeError =
        error instanceof AuthenticationError
          ? error
          : new AuthenticationError("PROFILE_UPDATE_FAILED");
      setStatus({
        kind: "alert",
        text: safeError.message,
        field: PHONE_ERROR_CODES.has(safeError.code) ? "phone" : undefined,
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className='profile__fields'>
      <ProfileField
        id='firstName'
        label='First Name'
        value={draft.firstName}
        onChange={edit("firstName")}
        autoComplete='given-name'
        required
      />
      <ProfileField
        id='lastName'
        label='Last Name'
        value={draft.lastName}
        onChange={edit("lastName")}
        autoComplete='family-name'
      />
      <ProfileField
        id='phone'
        label='Phone Number'
        type='tel'
        value={draft.phone}
        onChange={edit("phone")}
        autoComplete='tel'
        inputMode='tel'
        required
        aria-invalid={status.field === "phone" || undefined}
        aria-describedby={status.field === "phone" ? "details-message" : undefined}
      />
      <ProfileField id='email' label='Email' type='email' value={email} />

      {isDirty && (
        <div className='d-flex gap-2'>
          <button
            type='submit'
            className='btn chow-button'
            disabled={isSaving}
          >
            {isSaving ? "Saving…" : "Save changes"}
          </button>
          <button
            type='button'
            className='btn btn-link profile__cancel'
            disabled={isSaving}
            onClick={() => setDraft(saved)}
          >
            Cancel
          </button>
        </div>
      )}

      {status.text && (
        <p
          id='details-message'
          role={status.kind}
          className={`mb-0 ${status.kind === "alert" ? "auth__message" : "albert-sans-400"}`}
        >
          {status.text}
        </p>
      )}
    </form>
  );
}

function PreviousOrders({ token }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const current =
    result?.token === token && result?.attempt === attempt ? result : null;

  useEffect(() => {
    const controller = new AbortController();

    fetchOrderHistory(token, { signal: controller.signal })
      .then((orders) => setResult({ token, attempt, orders }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        const message =
          error instanceof OrderHistoryError
            ? error.message
            : new OrderHistoryError().message;
        setResult({ token, attempt, error: message });
      });

    return () => controller.abort();
  }, [token, attempt]);

  if (!current) {
    return (
      <p role='status' className='albert-sans-400'>
        Loading your orders…
      </p>
    );
  }

  if (current.error) {
    return (
      <div role='alert'>
        <p className='auth__message mb-2'>{current.error}</p>
        <button
          type='button'
          className='btn btn-link profile__cancel p-0'
          onClick={() => setAttempt((n) => n + 1)}
        >
          Try again
        </button>
      </div>
    );
  }

  if (current.orders.length === 0) {
    return <p className='albert-sans-400'>No previous orders yet.</p>;
  }

  return (
    <ul className='list-unstyled m-0 d-flex flex-column gap-2'>
      {current.orders.map((order) => (
        <li key={order.id}>
          <Link
            to={`/orders/${encodeURIComponent(order.id)}`}
            className='profile__pill profile__order albert-sans-300'
          >
            <span className='text-truncate me-3'>
              {order.vendorName ?? "Order"}
            </span>
            <time dateTime={order.createdAt} className='flex-shrink-0'>
              {dateFormatter.format(new Date(order.createdAt))}
            </time>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function AccountPage() {
  const { user, session } = useAuth();
  const navigate = useNavigate();

  const [isSigningOut, setIsSigningOut] = useState(false);
  const [message, setMessage] = useState("");

  const metadata = user?.user_metadata ?? {};
  const savedDetails = {
    ...splitName(metadata.display_name),
    phone: metadata.phone?.trim() ?? "",
  };

  function openOrder(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const orderId = String(fields.get("orderId") ?? "").trim();

    if (orderId) navigate(`/orders/${encodeURIComponent(orderId)}`);
  }

  async function handleLogout() {
    if (isSigningOut) return;

    setMessage("");
    setIsSigningOut(true);

    try {
      await signOut(supabase);
    } catch {
      const safeError = new AuthenticationError("SIGN_OUT_FAILED");
      setMessage(safeError.message);
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <main className='container pt-5 px-4 profile'>
      <h1 className='bagel-fat-one-regular profile__title'>Profile</h1>

      <section aria-label='Your details'>
        <DetailsForm saved={savedDetails} email={user?.email} />
      </section>

      <section aria-labelledby='previous-orders' className='profile__orders'>
        <h2
          id='previous-orders'
          className='bagel-fat-one-regular profile__subtitle'
        >
          Previous Orders
        </h2>

        <PreviousOrders token={session?.access_token} />

        <form onSubmit={openOrder} className='mt-4'>
          <label htmlFor='orderId' className='albert-sans-300 mb-2'>
            Pickup order ID
          </label>
          <div className='d-flex gap-2'>
            <input
              id='orderId'
              name='orderId'
              className='profile__pill albert-sans-400'
              required
            />
            <button type='submit' className='btn chow-button flex-shrink-0'>
              View status
            </button>
          </div>
        </form>
      </section>

      <button
        type='button'
        className='btn chow-button mt-5'
        onClick={handleLogout}
        disabled={isSigningOut}
      >
        {isSigningOut ? "Logging out…" : "Log out"}
      </button>

      {message && (
        <p role='alert' className='auth__message mt-3'>
          {message}
        </p>
      )}

      <p>
        <Link to='/home'>Home</Link>
      </p>
    </main>
  );
}
