import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { useAuth } from "../../auth/AuthProvider.jsx";
import { supabase } from "../../lib/supabase.js";
import { fetchVendorProfile } from "../../services/vendorProfileService.js";
import VendorProfileForm from "./VendorProfileForm.jsx";
import "./vendorProfile.css";
import LogoutButton from "../../components/LogoutButton.jsx";

function VendorProfileContent({ vendorId, userId, hasToken }) {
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
        if (!supabase || !hasToken) {
          throw new Error("Authentication is required.");
        }

        const { data, error: sessionError } = await supabase.auth.getSession();

        const session = data?.session;

        if (
          sessionError ||
          !session?.access_token ||
          session.user?.id !== userId
        ) {
          throw new Error("Authentication is required.");
        }

        if (controller.signal.aborted) return;

        const profileData = await fetchVendorProfile(
          vendorId,
          session.access_token,
          controller.signal,
        );

        if (!controller.signal.aborted) {
          setProfile(profileData);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setError(error.message || "Could not load the vendor profile.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadProfile();

    return () => controller.abort();
  }, [vendorId, userId, hasToken]);

  return (
    <section className='vendor-profile'>
      <div className='d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4'>
        <h1 className='mb-0'>Profile</h1>

        <div className='text-end'>
          <LogoutButton className='px-4 py-2 rounded-4' />
        </div>
      </div>

      {loading ? (
        <p role='status'>Loading vendor profile...</p>
      ) : error ? (
        <p role='alert' className='vendor-profile__error'>
          {error}
        </p>
      ) : profile ? (
        <VendorProfileForm
          profile={profile}
          userId={userId}
          onProfileSaved={setProfile}
        />
      ) : null}
    </section>
  );
}

export default function VendorProfilePage() {
  const { vendorId } = useParams();
  const { session, user } = useAuth();

  return (
    <VendorProfileContent
      key={`${user?.id}:${vendorId}`}
      vendorId={vendorId}
      userId={user?.id}
      hasToken={Boolean(session?.access_token)}
    />
  );
}
