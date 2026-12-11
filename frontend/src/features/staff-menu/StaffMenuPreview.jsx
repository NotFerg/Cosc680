import { useRef, useState } from "react";
import { StaffMenuRequestError } from "../../services/staffMenuService.js";
import StaffMenuWorkspace from "./StaffMenuWorkspace.jsx";

const storageKey = "chowchurch-staff-menu-preview";
const initialItems = [
  { item_no: 1, name: "Kūmara bowl", description: "Roasted kūmara, greens and lemon dressing", price_nzd: 14.5, is_available: true },
  { item_no: 2, name: "Mushroom toastie", description: "Field mushrooms and aged cheddar", price_nzd: 12, is_available: false },
];

function readItems() {
  const stored = sessionStorage.getItem(storageKey);
  return stored ? JSON.parse(stored) : initialItems;
}

export default function StaffMenuPreview() {
  const scenario = useRef("normal");
  const [version, setVersion] = useState(0);
  const [source] = useState(() => {
    function save(changes, itemNo) {
      if (scenario.current === "reject") {
        throw new StaffMenuRequestError("Fixture rejected the save. Your draft is still here.", 400);
      }
      const items = readItems();
      const oldItem = items.find((row) => row.item_no === itemNo);
      const saved = {
        description: null,
        is_available: true,
        item_no: itemNo ?? Math.max(0, ...items.map((row) => row.item_no)) + 1,
        ...oldItem,
        ...changes,
      };
      saved.price_nzd = Number(saved.price_nzd);
      const next = oldItem ? items.map((row) => row.item_no === itemNo ? saved : row) : [...items, saved];
      sessionStorage.setItem(storageKey, JSON.stringify(next));
      if (scenario.current === "uncertain") throw new Error("Fixture lost the save response.");
      return saved;
    }

    return {
      async list() {
        if (scenario.current === "load-error") throw new Error("Fixture cannot load the menu.");
        return readItems();
      },
      async create(changes) { return save(changes); },
      async update(itemNo, changes) { return save(changes, itemNo); },
    };
  });

  return (
    <>
      <aside className="container border-bottom py-3" aria-label="Fixture controls">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <label htmlFor="staff-menu-scenario">Fixture scenario</label>
          <select id="staff-menu-scenario" className="form-select w-auto"
            onChange={(event) => { scenario.current = event.target.value; }}>
            <option value="normal">Normal</option>
            <option value="reject">Rejected save</option>
            <option value="uncertain">Saved, response lost</option>
            <option value="load-error">Load failure</option>
          </select>
          <button className="btn btn-outline-secondary" type="button" onClick={() => setVersion(version + 1)}>Reload workspace</button>
          <button className="btn btn-outline-secondary" type="button" onClick={() => {
            sessionStorage.setItem(storageKey, "[]");
            setVersion(version + 1);
          }}>Empty menu</button>
          <button className="btn btn-outline-secondary" type="button" onClick={() => {
            sessionStorage.removeItem(storageKey);
            setVersion(version + 1);
          }}>Reset items</button>
        </div>
      </aside>
      <StaffMenuWorkspace key={version} source={source} />
    </>
  );
}
