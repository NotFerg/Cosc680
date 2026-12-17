import { useId, useState } from "react";

const priceFormat = /^[0-9]{1,8}(\.[0-9]{1,2})?$/;

export default function MenuItemForm({ item, onSave, onCancel, busy, needsReload, saveError }) {
  const id = useId();
  const [name, setName] = useState(item?.name ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [price, setPrice] = useState(item ? String(item.price_nzd) : "");
  const [errors, setErrors] = useState({});

  function submit(event) {
    event.preventDefault();
    if (busy || needsReload) return;

    const changes = {};
    const nextErrors = {};
    const cleanName = name.trim();
    const cleanDescription = description.trim() || null;
    if (!item || name !== item.name) {
      if (!cleanName) nextErrors.name = "Enter an item name.";
      else changes.name = cleanName;
    }
    if (!item || description !== (item.description ?? "")) {
      changes.description = cleanDescription;
    }
    if (!item || price !== String(item.price_nzd)) {
      const cleanPrice = price.trim();
      if (!priceFormat.test(cleanPrice) || Number(cleanPrice) > 21474836.47) {
        nextErrors.price = "Enter a non-negative NZD price up to 21,474,836.47 with at most two decimal places.";
      } else {
        changes.price_nzd = cleanPrice;
      }
    }
    setErrors(nextErrors);
    if (!Object.keys(nextErrors).length && Object.keys(changes).length) onSave(changes);
  }

  const unchanged = item && name === item.name && description === (item.description ?? "") &&
    price === String(item.price_nzd);

  return (
    <form className="border rounded p-3 p-md-4 mb-4"
      aria-labelledby={id} noValidate onSubmit={submit}>
      <h2 id={id} className="h5 mb-3">{item ? "Edit item" : "Add item"}</h2>
      <fieldset disabled={busy} className="d-grid gap-3">
        <div>
          <label className="form-label" htmlFor={id + "-name"}>Name</label>
          <input id={id + "-name"} className="form-control" value={name} required autoFocus
            onChange={(event) => setName(event.target.value)} aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? id + "-name-error" : undefined} />
          {errors.name && <p id={id + "-name-error"} className="text-danger small mb-0" role="alert">{errors.name}</p>}
        </div>
        <div>
          <label className="form-label" htmlFor={id + "-description"}>Description (optional)</label>
          <textarea id={id + "-description"} className="form-control" rows={3} value={description}
            onChange={(event) => setDescription(event.target.value)} />
        </div>
        <div>
          <label className="form-label" htmlFor={id + "-price"}>Price (NZD)</label>
          <input id={id + "-price"} className="form-control staff-menu-price" inputMode="decimal"
            value={price} required onChange={(event) => setPrice(event.target.value)}
            aria-invalid={Boolean(errors.price)} aria-describedby={errors.price ? id + "-price-error" : undefined} />
          {errors.price && <p id={id + "-price-error"} className="text-danger small mb-0" role="alert">{errors.price}</p>}
        </div>
        <div className="d-flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary chow-button" disabled={unchanged || needsReload}>
            {busy ? "Saving…" : "Save item"}
          </button>
          <button type="button" className="btn btn-outline-secondary" onClick={onCancel}>Cancel</button>
        </div>
      </fieldset>
      {saveError && <p className="alert alert-danger mt-3 mb-0" role="alert">{saveError}</p>}
    </form>
  );
}
