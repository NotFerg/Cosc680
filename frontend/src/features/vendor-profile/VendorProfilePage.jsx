
import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { useAuth } from "../../auth/AuthProvider.jsx";
import { fetchVendorProfile } from "../../services/vendorProfileService.js";
import VendorProfileForm from "./VendorProfileForm.jsx";
import "./vendorProfile.css";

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
        <VendorProfileForm profile={profile} />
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
