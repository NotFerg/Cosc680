
import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router";

import { useAuth } from "../../auth/AuthProvider.jsx";
import { supabase } from "../../lib/supabase.js";

import {
  fetchVendorStatus,
  saveVendorStatus,
  VendorStatusRequestError,
} from "../../services/vendorStatusService.js";

import {
  fetchVendorProfile,
} from "../../services/vendorProfileService.js";

import VendorLocationMap from
  "../vendor-profile/VendorLocationMap.jsx";

import "./vendorStatus.css";

const STATUS_OPTIONS = [
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
  { value: "sold_out", label: "Sold Out" },
];

async function getAccessToken(userId) {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  const { data, error } = await supabase.auth.getSession();
  const session = data?.session;

  if (
    error ||
    !session?.access_token ||
    session.user?.id !== userId
  ) {
    throw new Error("Authentication is required.");
  }

  return session.access_token;
}

function VendorStatusContent({ vendorId, userId }) {
  const [status, setStatus] = useState(null);
  const [location, setLocation] = useState(null);

  const [loading, setLoading] = useState(true);
  const [locationLoading, setLocationLoading] =
    useState(true);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [locationError, setLocationError] = useState("");
  const [message, setMessage] = useState("");

  const [reloadRequired, setReloadRequired] =
    useState(false);

  const saveLock = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadStatus() {
      try {
        const token = await getAccessToken(userId);

        if (controller.signal.aborted) return;

        const result = await fetchVendorStatus(
          vendorId,
          token,
          controller.signal,
        );

        if (!controller.signal.aborted) {
          setStatus(result.status);
        }

      } catch (error) {
        if (!controller.signal.aborted) {
          setError(
            error.message || "Could not load vendor status.",
          );
        }

      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    async function loadLocation() {
      try {
        const token = await getAccessToken(userId);

        if (controller.signal.aborted) return;

        const profile = await fetchVendorProfile(
          vendorId,
          token,
          controller.signal,
        );

        if (!controller.signal.aborted) {
          setLocation(profile.location);
        }

      } catch {
        if (!controller.signal.aborted) {
          setLocationError("Could not load vendor location.");
        }

      } finally {
        if (!controller.signal.aborted) {
          setLocationLoading(false);
        }
      }
    }

    loadStatus();
    loadLocation();

    return () => controller.abort();

  }, [vendorId, userId]);

  async function handleStatusChange(nextStatus) {
    if (
      loading ||
      saveLock.current ||
      reloadRequired ||
      status === null ||
      nextStatus === status
    ) {
      return;
    }

    saveLock.current = true;

    setSaving(true);
    setError("");
    setMessage("");

    let patchStarted = false;

    try {
      const token = await getAccessToken(userId);

      patchStarted = true;

      const result = await saveVendorStatus(
        vendorId,
        token,
        nextStatus,
      );

      setStatus(result.status);
      setMessage("Status updated successfully.");

    } catch (error) {
      const confirmedRejection =
        error instanceof VendorStatusRequestError &&
        [400, 401, 403, 404, 413].includes(error.status);

      if (!patchStarted || confirmedRejection) {
        setError(
          error.message || "Could not update vendor status.",
        );
      } else {
        setStatus(null);
        setReloadRequired(true);

        setError(
          "The status update could not be confirmed. " +
          "Refresh the page before trying again.",
        );
      }

    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  return (
    <section className="vendor-status">
      <h1>Status</h1>

      {loading && (
        <p role="status">Loading vendor status...</p>
      )}

      <fieldset
        className="vendor-status__options"
        aria-label="Operating status"
        disabled={
          loading ||
          saving ||
          reloadRequired ||
          status === null
        }
      >
        {STATUS_OPTIONS.map((option) => (
          <label
            key={option.value}
            className="vendor-status__option"
          >
            <input
              type="radio"
              name="vendor-status"
              value={option.value}
              checked={status === option.value}
              onChange={() =>
                handleStatusChange(option.value)
              }
            />

            <span>{option.label}</span>
          </label>
        ))}
      </fieldset>

      <div className="vendor-status__feedback">
        {saving && (
          <p role="status">Updating status...</p>
        )}

        {message && (
          <p
            role="status"
            className="vendor-status__success"
          >
            {message}
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="vendor-status__error"
          >
            {error}
          </p>
        )}
      </div>

      <div className="vendor-status__location">
        <div className="vendor-status__location-label">
          <span>Location</span>

          {location?.label && (
            <span>{location.label}</span>
          )}
        </div>

        {locationLoading ? (
          <p role="status">Loading vendor location...</p>
        ) : locationError ? (
          <p
            role="alert"
            className="vendor-status__error"
          >
            {locationError}
          </p>
        ) : (
          <VendorLocationMap location={location} />
        )}
      </div>
    </section>
  );
}

export default function VendorStatusPage() {
  const { vendorId } = useParams();
  const { session, user } = useAuth();

  if (!session?.access_token || !user?.id) {
    return (
      <p role="status">Authentication is required.</p>
    );
  }

  return (
    <VendorStatusContent
      key={`${user.id}:${vendorId}`}
      vendorId={vendorId}
      userId={user.id}
    />
  );
}
