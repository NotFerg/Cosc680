import { useCallback, useEffect, useId, useRef, useState } from "react";
import { StaffMenuRequestError } from "../../services/staffMenuService.js";
import MenuItemForm from "./MenuItemForm.jsx";
import "./staffMenu.css";

const formatPrice = new Intl.NumberFormat("en-NZ", { style: "currency", currency: "NZD" });

function errorMessage(error, fallback) {
  if (error?.status === 401) return "Your session has expired. Sign in again to manage this menu.";
  if (error?.status === 403) return "You do not have staff access to this menu.";
  return error instanceof StaffMenuRequestError && error.status < 500 ? error.message : fallback;
}

export default function StaffMenuWorkspace({ source }) {
  const titleId = useId();
  const [items, setItems] = useState(null);
  const [editor, setEditor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const saving = useRef(false);
  const activeRead = useRef(null);
  const mounted = useRef(false);
  const addButton = useRef(null);

  const loadMenu = useCallback(async () => {
    activeRead.current?.abort();
    const controller = new AbortController();
    activeRead.current = controller;
    setLoading(true);
    setLoadError("");
    try {
      const loaded = await source.list(controller.signal);
      if (controller.signal.aborted) return false;
      setItems(loaded);
      setNeedsReload(false);
      return true;
    } catch (error) {
      if (!controller.signal.aborted) {
        setLoadError(errorMessage(error, "Could not load the menu. Try again."));
        if (error?.status === 401 || error?.status === 403) setItems(null);
      }
      return false;
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [source]);

  useEffect(() => {
    mounted.current = true;
    loadMenu();
    return () => {
      mounted.current = false;
      activeRead.current?.abort();
    };
  }, [loadMenu]);

  function openEditor(item = null) {
    setNotice("");
    setSaveError("");
    setEditor({ item });
  }

  function closeEditor() {
    setEditor(null);
    setSaveError("");
    requestAnimationFrame(() => addButton.current?.focus());
  }

  async function save(changes, item, fromForm) {
    if (saving.current || needsReload) return;
    saving.current = true;
    setBusy(true);
    setSaveError("");
    setNotice("");
    try {
      const saved = item
        ? await source.update(item.item_no, changes)
        : await source.create(changes);
      if (!mounted.current) return;
      setItems((current) => current && (item
        ? current.map((row) => row.item_no === saved.item_no ? saved : row)
        : [...current, saved].sort((left, right) => left.item_no - right.item_no)));
      if (fromForm) closeEditor();
      setNotice(item ? (fromForm ? "Item updated." : "Availability updated.") : "Item added.");
    } catch (error) {
      if (!mounted.current) return;
      const uncertain = !(error instanceof StaffMenuRequestError) || error.status >= 500;
      if (uncertain) {
        setNeedsReload(true);
        setSaveError("Could not confirm the save. Checking the menu…");
        const reloaded = await loadMenu();
        setSaveError(reloaded
          ? "Could not confirm the save. Check the refreshed menu before trying again."
          : "Could not confirm the save. Reload the menu before trying again.");
      } else {
        setSaveError(errorMessage(error, "Could not save the item. Try again."));
        if (error.status === 401 || error.status === 403) {
          setItems(null);
          setNeedsReload(true);
        }
        if (error.status === 409) setNeedsReload(true);
      }
    } finally {
      saving.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  const actionsDisabled = loading || busy || needsReload || !items;

  return (
    <section className="container staff-menu py-4" aria-labelledby={titleId}>
      <header className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
        <h1 id={titleId} className="mb-0">Menu</h1>
        <button type="button" className="btn btn-primary chow-button" ref={addButton}
          disabled={actionsDisabled || Boolean(editor)} onClick={() => openEditor()}>
          Add Item
        </button>
      </header>
      {loading && <p role="status">Loading menu…</p>}
      {loadError && <p className="alert alert-danger" role="alert">{loadError}</p>}
      {(loadError || needsReload) && <button className="btn btn-outline-secondary mb-3"
        type="button" onClick={loadMenu} disabled={loading || busy}>Reload menu</button>}
      {notice && <p className="alert alert-success" role="status">{notice}</p>}
      {!editor && saveError && <p className="alert alert-danger" role="alert">{saveError}</p>}
      {editor && <MenuItemForm item={editor.item} busy={busy} needsReload={needsReload || loading || !items}
        onSave={(changes) => save(changes, editor.item, true)} onCancel={closeEditor} saveError={saveError} />}
      {items?.length === 0 && <p role="status">No menu items yet.</p>}
      {items?.length > 0 && (
        <ul className="list-group">
          {items.map((item) => (
            <li key={item.item_no} className="list-group-item staff-menu-item">
              <span className="staff-menu-placeholder rounded" aria-hidden="true" />
              <div className="text-break">
                <h2 className="h6 mb-1">{item.name}</h2>
                {item.description && <p className="small text-body-secondary mb-1">{item.description}</p>}
                <p className="mb-1">{formatPrice.format(item.price_nzd)}</p>
                <span className={item.is_available ? "badge text-bg-success" : "badge text-bg-secondary"}>
                  {item.is_available ? "Available" : "Unavailable"}
                </span>
              </div>
              <div className="staff-menu-actions d-flex flex-wrap gap-2">
                <button type="button" className="btn btn-sm btn-outline-primary"
                  aria-label={`Edit ${item.name}`} disabled={actionsDisabled || Boolean(editor)}
                  onClick={() => openEditor(item)}>Edit</button>
                <button type="button" className="btn btn-sm btn-outline-secondary"
                  aria-label={`Mark ${item.name} ${item.is_available ? "unavailable" : "available"}`}
                  disabled={actionsDisabled || Boolean(editor)}
                  onClick={() => save({ is_available: !item.is_available }, item, false)}>
                  {item.is_available ? "Mark unavailable" : "Mark available"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
