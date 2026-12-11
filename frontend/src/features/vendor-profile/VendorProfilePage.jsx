
import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { useAuth } from "../../auth/AuthProvider.jsx";
import { fetchVendorProfile } from "../../services/vendorProfileService.js";
import "./vendorProfile.css";

const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

function formatBusinessHours(hours) {
  if (!hours) return "Not set";

  if (hours.isClosed) return "Closed";

  return `${hours.openingTime.slice(0, 5)} - ${hours.closingTime.slice(0, 5)}`;
}

function VendorProfileContent({ vendorId, token }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setError("");
    setProfile(null);

    async function loadProfile() {
      try {
        const data = await fetchVendorProfile(
          vendorId,
          token,
          controller.signal,
        );

        if (!controller.signal.aborted) {
          setProfile(data);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setError(
            error.message || "Could not load the vendor profile.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    if (!token) {
      setError("Authentication is required.");
      setLoading(false);
    } else {
      loadProfile();
    }

    return () => controller.abort();
  }, [vendorId, token]);

  return (
    <section className="vendor-profile">
      <h1>Profile</h1>

      {loading ? (
        <p role="status">Loading vendor profile...</p>
      ) : error ? (
        <p role="alert" className="vendor-profile__error">
          {error}
        </p>
      ) : profile ? (
        <>
          <div className="vendor-profile__details">
            <div>
              <h2>Name</h2>
              <p>{profile.name}</p>
            </div>

            <div>
              <h2>Category</h2>
              <p>{profile.cuisine}</p>
            </div>

            <div>
              <h2>Description</h2>
              <p>{profile.description || "No description provided."}</p>
            </div>

            <div>
              <h2>Location</h2>

              {profile.location ? (
                <p>
                  {profile.location.label ||
                    `${profile.location.latitude}, ${profile.location.longitude}`}
                </p>
              ) : (
                <p>No location set.</p>
              )}
            </div>

            <div>
              <h2>Image</h2>

              {profile.imageUrl ? (
                <img
                  className="vendor-profile__image"
                  src={profile.imageUrl}
                  alt={profile.name}
                />
              ) : (
                <p>No image uploaded.</p>
              )}
            </div>
          </div>

          <div className="vendor-profile__hours">
            <h2>Business Hours</h2>

            <dl>
              {days.map((day, index) => {
                const hours = profile.businessHours.find(
                  (entry) => entry.dayOfWeek === index + 1,
                );

                return (
                  <div
                    className="vendor-profile__hours-row"
                    key={day}
                  >
                    <dt>{day}</dt>
                    <dd>{formatBusinessHours(hours)}</dd>
                  </div>
                );
              })}
            </dl>
          </div>
        </>
      ) : null}
    </section>
  );
}

export default function VendorProfilePage() {
  const { vendorId } = useParams();
  const { session, user } = useAuth();
  const token = session?.access_token;

  return (
    <VendorProfileContent
      key={`${user?.id}:${vendorId}`}
      vendorId={vendorId}
      token={token}
    />
  );
}
