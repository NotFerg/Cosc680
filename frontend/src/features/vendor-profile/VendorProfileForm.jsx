const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];
import { useEffect, useState } from "react";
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

export default function VendorProfileForm({ profile }) {
  const [form, setForm] = useState(() => ({
    name: profile.name,
    cuisine: profile.cuisine,
    description: profile.description,
    businessHours: initializeBusinessHours(profile.businessHours),
  }));

  const [selectedImage, setSelectedImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [imageError, setImageError] = useState("");

  const errors = validateProfileForm(form);

  useEffect(() => {
    if (!selectedImage) {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(selectedImage);

    setPreviewUrl(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [selectedImage]);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function handleHoursChange(dayOfWeek, field, value) {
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
    setSelectedImage(null);
    setImageError("");
  }


  return (
    <form
      className="vendor-profile__form"
      onSubmit={(event) => event.preventDefault()}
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

          <VendorLocationMap location={profile.location} />

          {profile.location?.label && (
            <p className="vendor-profile__location-label">
              {profile.location.label}
            </p>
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

          {selectedImage && (
            <div className="vendor-profile__image-selection">
              <p>{selectedImage.name}</p>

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
    </form>
  );
}
