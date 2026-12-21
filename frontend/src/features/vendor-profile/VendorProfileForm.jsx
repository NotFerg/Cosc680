const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];
import { useEffect, useRef, useState } from "react";
import VendorLocationMap from "./VendorLocationMap.jsx";

const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

import { supabase } from "../../lib/supabase.js";

import {
  fetchVendorProfile,
  saveVendorProfile,
  VendorProfileRequestError,
} from "../../services/vendorProfileService.js";

import {
  uploadVendorImage,
} from "../../services/vendorImageService.js";

function initializeBusinessHours(businessHours) {
  return days.map((_, index) => {
    const dayOfWeek = index + 1;

    const existing = businessHours.find(
      (entry) => entry.dayOfWeek === dayOfWeek,
    );

    return {
      dayOfWeek,
      status: !existing
        ? "unset"
        : existing.isClosed
          ? "closed"
          : "open",
      openingTime: existing?.openingTime?.slice(0, 5) ?? "",
      closingTime: existing?.closingTime?.slice(0, 5) ?? "",
    };
  });
}

function initializeProfileForm(profile) {
  return {
    name: profile.name,
    cuisine: profile.cuisine,
    description: profile.description,
    businessHours: initializeBusinessHours(
      profile.businessHours,
    ),
  };
}

function validateProfileForm(form) {
  const errors = {};

  if (!form.name.trim()) {
    errors.name = "Name is required.";
  } else if (form.name.trim().length > 100) {
    errors.name = "Name must not exceed 100 characters.";
  }

  if (!form.cuisine.trim()) {
    errors.cuisine = "Category is required.";
  } else if (form.cuisine.trim().length > 50) {
    errors.cuisine = "Category must not exceed 50 characters.";
  }

  if (form.description.length > 1000) {
    errors.description =
      "Description must not exceed 1000 characters.";
  }

  for (const hours of form.businessHours) {
    if (hours.status !== "open") continue;

    const key = `hours-${hours.dayOfWeek}`;

    if (!hours.openingTime || !hours.closingTime) {
      errors[key] = "Opening and closing times are required.";
    } else if (hours.openingTime >= hours.closingTime) {
      errors[key] = "Closing time must be later than opening time.";
    }
  }

  return errors;
}

function buildProfileChanges(form) {
  return {
    name: form.name.trim(),
    cuisine: form.cuisine.trim(),
    description: form.description,

    businessHours: form.businessHours
      .filter((hours) => hours.status !== "unset")
      .map((hours) => ({
        dayOfWeek: hours.dayOfWeek,

        openingTime:
          hours.status === "closed"
            ? null
            : hours.openingTime,

        closingTime:
          hours.status === "closed"
            ? null
            : hours.closingTime,

        isClosed: hours.status === "closed",
      })),
  };
}

function locationFields(location) {
  return {
    latitude: location?.latitude?.toString() ?? "",
    longitude: location?.longitude?.toString() ?? "",
    label: location?.label ?? "",
  };
}

function readCoordinate(value, limit) {
  const text = value.trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return null;
  const coordinate = Number(text);
  return Number.isFinite(coordinate) && Math.abs(coordinate) <= limit ? coordinate : null;
}

export default function VendorProfileForm({
  profile,
  userId,
  onProfileSaved,
}) {
  const [form, setForm] = useState(() =>
    initializeProfileForm(profile),
  );

  const [locationDraft, setLocationDraft] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [imageError, setImageError] = useState("");

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [reloadRequired, setReloadRequired] = useState(false);
  const saveLock = useRef(false);

  const errors = validateProfileForm(form);
  const originalChanges = buildProfileChanges(
    initializeProfileForm(profile),
  );

  const currentChanges = buildProfileChanges(form);

  const savedLocation = locationFields(profile.location);
  const latitude = locationDraft && readCoordinate(locationDraft.latitude, 90);
  const longitude = locationDraft && readCoordinate(locationDraft.longitude, 180);
  const label = locationDraft?.label.trim();
  const labelChanged = locationDraft !== null && label !== savedLocation.label.trim();
  const coordinatesChanged = locationDraft !== null && (
    (latitude ?? locationDraft.latitude.trim()) !== (profile.location?.latitude ?? "") ||
    (longitude ?? locationDraft.longitude.trim()) !== (profile.location?.longitude ?? "")
  );
  const locationChanged = coordinatesChanged || labelChanged;
  const invalidLocation = locationChanged && (latitude === null || longitude === null);
  const locationPreview = locationDraft && latitude !== null && longitude !== null
    ? { latitude, longitude, label: labelChanged ? label : savedLocation.label }
    : profile.location;

  const isDirty =
    locationChanged ||
    selectedImage !== null ||
    JSON.stringify(currentChanges) !==
      JSON.stringify(originalChanges);

  useEffect(() => {
    if (!selectedImage) {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(selectedImage);

    setPreviewUrl(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [selectedImage]);

  function clearSaveFeedback() {
    setSaveMessage("");
    setSaveError("");
  }

  function handleChange(event) {
    const { name, value } = event.target;
    clearSaveFeedback();
    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function handleLocationChange(event) {
    const { name, value } = event.target;
    clearSaveFeedback();
    setLocationDraft((previous) => ({ ...previous, [name]: value }));
  }

  function handleLocationSelection({ lat, lng }) {
    if (saveLock.current || reloadRequired) return;

    clearSaveFeedback();
    setLocationDraft((previous) => ({
      ...previous,
      latitude: lat.toFixed(5),
      longitude: lng.toFixed(5),
    }));
  }

  function handleCancelLocation() {
    if (locationChanged) clearSaveFeedback();
    setLocationDraft(null);
  }

  function handleHoursChange(dayOfWeek, field, value) {
    clearSaveFeedback();
    setForm((previous) => ({
      ...previous,
      businessHours: previous.businessHours.map((hours) =>
        hours.dayOfWeek === dayOfWeek
          ? { ...hours, [field]: value }
          : hours,
      ),
    }));
  }

  function handleImageChange(event) {
    const file = event.target.files?.[0];

    if (!file) return;
    clearSaveFeedback();

    // Allow the same file to be selected again.
    event.target.value = "";

    setImageError("");

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setImageError("Please select a JPG, PNG or WebP image.");
      return;
    }

    if (file.size === 0 || file.size > MAX_IMAGE_SIZE) {
      setImageError("Image size must be between 1 byte and 5 MiB.");
      return;
    }

    setSelectedImage(file);
  }

  function handleCancelImage() {
    clearSaveFeedback();
    setSelectedImage(null);
    setImageError("");
  }

  async function getCurrentAccessToken() {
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

  async function handleSubmit(event) {
    event.preventDefault();

    // Prevent duplicate or unsafe submissions.

    if (saveLock.current || reloadRequired || !isDirty) return;

    if (
      Object.keys(validateProfileForm(form)).length > 0 ||
      invalidLocation ||
      imageError
    ) {
      setSaveMessage("");
      setSaveError("Please correct the form errors before saving.");
      return;
    }

    saveLock.current = true;
    setSaving(true);
    setSaveError("");
    setSaveMessage("");

    let patchStarted = false;
    let saveConfirmed = false;

    try {
      // Confirm the current authenticated identity.

      await getCurrentAccessToken();

      // Convert form data to the API request format.

      const changes = buildProfileChanges(form);
      if (locationChanged) {
        changes.location = { latitude, longitude };
        if (labelChanged) changes.location.label = label;
      }

      // Upload a new image only when one has been selected.

      if (selectedImage) {
        changes.imagePath = await uploadVendorImage(
          supabase,
          profile.id,
          selectedImage,
        );
      }

      // Obtain the latest token before saving.

      const token = await getCurrentAccessToken();

      // Save profile details and business hours.

      patchStarted = true;

      await saveVendorProfile(
        profile.id,
        token,
        changes,
      );

      saveConfirmed = true;

      // Reload the profile after confirmed database save.

      const latestToken = await getCurrentAccessToken();

      const updatedProfile = await fetchVendorProfile(
        profile.id,
        latestToken,
      );

      // Update local form state.

      setForm(initializeProfileForm(updatedProfile));

      onProfileSaved(updatedProfile);
      setLocationDraft(null);

      setSelectedImage(null);
      setImageError("");

      setSaveMessage("Profile saved successfully.");

    } catch (error) {
      if (saveConfirmed) {
        setReloadRequired(true);

        setSaveMessage("Profile saved successfully.");

        setSaveError(
          "Could not reload the latest profile. Refresh the page before editing again.",
        );

      } else if (
        patchStarted &&
        !(
          error instanceof VendorProfileRequestError &&
          [400, 401, 403, 413].includes(error.status)
        )
      ) {
        setReloadRequired(true);

        setSaveError(
          "The save outcome could not be confirmed. Refresh the page before trying again.",
        );

      } else {
        setSaveError(
          error.message || "Could not save the vendor profile.",
        );
      }

    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  return (
    <form
      className="vendor-profile__editor"
      onSubmit={handleSubmit}
      aria-busy={saving}
    >
      <fieldset
        className="vendor-profile__form"
        disabled={saving || reloadRequired}
      >
      <div className="vendor-profile__column">
        <div className="vendor-profile__field">
          <label htmlFor="vendor-name">Name</label>

          <input
            id="vendor-name"
            name="name"
            type="text"
            value={form.name}
            onChange={handleChange}
            maxLength={100}
            aria-invalid={Boolean(errors.name)}
            required
          />
          {errors.name && (
            <p role="alert" className="vendor-profile__field-error">
              {errors.name}
            </p>
          )}
        </div>

        <div className="vendor-profile__field">
          <label htmlFor="vendor-cuisine">Category</label>

          <input
            id="vendor-cuisine"
            name="cuisine"
            type="text"
            value={form.cuisine}
            onChange={handleChange}
            maxLength={50}
            aria-invalid={Boolean(errors.cuisine)}
            required
          />
          {errors.cuisine && (
            <p role="alert" className="vendor-profile__field-error">
              {errors.cuisine}
            </p>
          )}
        </div>

        <div className="vendor-profile__field">
          <label htmlFor="vendor-description">Description</label>

          <textarea
            id="vendor-description"
            name="description"
            value={form.description}
            onChange={handleChange}
            maxLength={1000}
            aria-invalid={Boolean(errors.description)}
            rows={8}
          />
          {errors.description && (
            <p role="alert" className="vendor-profile__field-error">
              {errors.description}
            </p>
          )}
        </div>

        <div className="vendor-profile__location">
          <h2>Location</h2>

          {locationDraft && (
            <p className="mb-2">Click or tap the map, or enter coordinates below.</p>
          )}
          <VendorLocationMap
            location={locationPreview}
            onSelect={locationDraft ? handleLocationSelection : undefined}
          />

          {locationPreview?.label && (
            <p className="vendor-profile__location-label">{locationPreview.label}</p>
          )}

          {locationDraft ? (
            <>
              <div className="vendor-profile__field">
                <label htmlFor="vendor-latitude">Latitude</label>
                <input
                  id="vendor-latitude"
                  name="latitude"
                  type="text"
                  value={locationDraft.latitude}
                  onChange={handleLocationChange}
                  aria-invalid={invalidLocation && latitude === null}
                  aria-describedby={invalidLocation ? "vendor-location-error" : undefined}
                />
              </div>
              <div className="vendor-profile__field">
                <label htmlFor="vendor-longitude">Longitude</label>
                <input
                  id="vendor-longitude"
                  name="longitude"
                  type="text"
                  value={locationDraft.longitude}
                  onChange={handleLocationChange}
                  aria-invalid={invalidLocation && longitude === null}
                  aria-describedby={invalidLocation ? "vendor-location-error" : undefined}
                />
              </div>
              <div className="vendor-profile__field">
                <label htmlFor="vendor-location-label">Location label (optional)</label>
                <input
                  id="vendor-location-label"
                  name="label"
                  type="text"
                  value={locationDraft.label}
                  onChange={handleLocationChange}
                />
              </div>
              {invalidLocation && (
                <p id="vendor-location-error" role="alert" className="vendor-profile__field-error">
                  Enter a latitude between -90 and 90 and a longitude between -180 and 180.
                </p>
              )}
              <button type="button" className="btn btn-outline-secondary" onClick={handleCancelLocation}>
                Cancel location edit
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={() => setLocationDraft(savedLocation)}
            >
              {profile.location ? "Edit location" : "Set location"}
            </button>
          )}
        </div>
      </div>

      <div className="vendor-profile__column">
        <div className="vendor-profile__image-panel">
          <h2>Image</h2>

          {previewUrl || profile.imageUrl ? (
            <img
              className="vendor-profile__image"
              src={previewUrl || profile.imageUrl}
              alt="Vendor profile preview"
            />
          ) : (
            <div className="vendor-profile__image-placeholder">
              No image uploaded.
            </div>
          )}

          <label
            className="vendor-profile__image-select"
            htmlFor="vendor-image"
          >
            {previewUrl || profile.imageUrl
              ? "Change image"
              : "Choose image"}
          </label>

          <input
            id="vendor-image"
            className="vendor-profile__file-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleImageChange}
          />

          <p className="vendor-profile__image-hint">
            JPG, PNG or WebP. Max 5 MiB.
          </p>

          {(selectedImage || imageError) && (
            <div className="vendor-profile__image-selection">
              {selectedImage && <p>{selectedImage.name}</p>}

              <button
                type="button"
                onClick={handleCancelImage}
              >
                Cancel selection
              </button>
            </div>
          )}

          {imageError && (
            <p role="alert" className="vendor-profile__error">
              {imageError}
            </p>
          )}
        </div>
          <div className="vendor-profile__hours">
            <h2>Business Hours</h2>

            <div className="vendor-profile__hours-list">
              {form.businessHours.map((hours) => (
                <div
                  className="vendor-profile__hours-row"
                  key={hours.dayOfWeek}
                >
                  <div className="vendor-profile__hours-header">
                    <label htmlFor={`status-${hours.dayOfWeek}`}>
                      {days[hours.dayOfWeek - 1]}
                    </label>

                    <select
                      id={`status-${hours.dayOfWeek}`}
                      value={hours.status}
                      onChange={(event) =>
                        handleHoursChange(
                          hours.dayOfWeek,
                          "status",
                          event.target.value,
                        )
                      }
                    >
                      <option
                        value="unset"
                        disabled={profile.businessHours.some(
                          (entry) =>
                            entry.dayOfWeek === hours.dayOfWeek,
                        )}
                      >
                        Not set
                      </option>

                      <option value="open">Open</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>

                  {hours.status === "open" && (
                    <div className="vendor-profile__time-inputs">
                      <div>
                        <label htmlFor={`opening-${hours.dayOfWeek}`}>
                          Opening time
                        </label>

                        <input
                          id={`opening-${hours.dayOfWeek}`}
                          type="time"
                          value={hours.openingTime}
                          required
                          onChange={(event) =>
                            handleHoursChange(
                              hours.dayOfWeek,
                              "openingTime",
                              event.target.value,
                            )
                          }
                        />
                      </div>

                      <div>
                        <label htmlFor={`closing-${hours.dayOfWeek}`}>
                          Closing time
                        </label>

                        <input
                          id={`closing-${hours.dayOfWeek}`}
                          type="time"
                          value={hours.closingTime}
                          required
                          onChange={(event) =>
                            handleHoursChange(
                              hours.dayOfWeek,
                              "closingTime",
                              event.target.value,
                            )
                          }
                        />
                      </div>
                    </div>
                  )}
                  {errors[`hours-${hours.dayOfWeek}`] && (
                    <p role="alert" className="vendor-profile__field-error">
                      {errors[`hours-${hours.dayOfWeek}`]}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
      </div>
    </fieldset>

    <div className="vendor-profile__save-area">
      {saving && (
        <p role="status">
          Saving profile...
        </p>
      )}

      {!saving && saveMessage && (
        <p
          role="status"
          className="vendor-profile__save-success"
        >
          {saveMessage}
        </p>
      )}

      {saveError && (
        <p
          role="alert"
          className="vendor-profile__error"
        >
          {saveError}
        </p>
      )}

      {isDirty &&
        !saving &&
        !reloadRequired &&
        !saveError &&
        !saveMessage && (
          <p
            role="status"
            className="vendor-profile__unsaved"
          >
            Unsaved changes
          </p>
        )}

      <button
        type="submit"
        className="vendor-profile__save-button"
        disabled={
          !isDirty ||
          saving ||
          reloadRequired ||
          Boolean(imageError) ||
          invalidLocation ||
          Object.keys(errors).length > 0
        }
      >
        {saving ? "Saving..." : "Save"}
      </button>
    </div>
  </form>
  );
}
