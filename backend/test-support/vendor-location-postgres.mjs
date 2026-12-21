import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";

// Supply an absolute import URL for PGlite installed outside the repository.
const { PGlite } = await import(process.env.LOCATION_PGLITE_MODULE);
const db = new PGlite();
const operator = "80000000-0000-4000-8000-000000000001";
const other = "80000000-0000-4000-8000-000000000002";
const customer = "80000000-0000-4000-8000-000000000003";
const locationRows = "SELECT vendor_id, latitude, longitude, location_label FROM public.vendor_locations ORDER BY vendor_id";
const insert = "INSERT INTO public.vendor_locations (vendor_id,latitude,longitude,location_label) VALUES (1,0,0,'')";
const proposal = "../sql/proposals/vendor-location-management";
const monday = [{ dayOfWeek: 1, openingTime: "09:00", closingTime: "17:00", isClosed: false }];

async function run(file) {
  await db.exec(await readFile(new URL(file, import.meta.url), "utf8"));
}

async function asRole(role, identity, check) {
  await db.exec("SET ROLE " + role);
  try {
    await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [identity ?? ""]);
    await check();
  } finally {
    await db.exec("RESET ROLE");
  }
}

function save(location, vendor = 1, name = "Updated truck", hours = []) {
  return db.query(
    "SELECT public.update_vendor_profile_with_location($1,$2,'Fusion','Saved',$3::jsonb,NULL,$4::jsonb) AS id",
    [vendor, name, JSON.stringify(hours), JSON.stringify(location)],
  );
}

before(async () => {
  await run("../test/fixtures/vendor-location-schema.sql");
  for (const file of ["schema", "permissions", "save"]) {
    await run(`../sql/proposals/vendor-profile-${file}.sql`);
  }
  await run(proposal + ".sql");
  console.log("Isolated PostgreSQL", (await db.query("SHOW server_version")).rows[0].server_version);
});

after(() => db.close());

test("starts with missing, published and unpublished locations and scopes direct writes and RPC calls", async () => {
  await asRole("anon", null, async () => {
    assert.deepEqual((await db.query(locationRows)).rows.map(row => row.vendor_id), [2]);
    await assert.rejects(db.query(insert), { code: "42501" });
    await assert.rejects(save({ latitude: 0, longitude: 0 }), { code: "42501" });
  });
  for (const identity of [customer, other, null]) {
    await asRole("authenticated", identity, async () => {
      assert.deepEqual((await db.query(locationRows)).rows.map(row => row.vendor_id), [2]);
      await assert.rejects(db.query(insert), { code: "42501" });
      await assert.rejects(save({ latitude: 0, longitude: 0 }), { code: "PT403" });
    });
  }
  await asRole("authenticated", operator, async () => {
    assert.deepEqual((await db.query(locationRows)).rows.map(row => row.vendor_id), [2, 3]);
    await assert.rejects(save({ latitude: 0, longitude: 0 }, 2), { code: "PT403" });
    assert.equal((await db.query("UPDATE public.vendor_locations SET latitude = 0 WHERE vendor_id = 2")).affectedRows, 0);
    await assert.rejects(db.query("UPDATE public.vendor_locations SET vendor_id = 1"), { code: "42501" });
    await assert.rejects(db.query("UPDATE public.vendor_locations SET updated_at = now()"), { code: "42501" });
    await assert.rejects(db.query("DELETE FROM public.vendor_locations"), { code: "42501" });
    await assert.rejects(db.query("UPDATE public.vendor_locations SET latitude = 91 WHERE vendor_id = 3"), { code: "23514" });
    const inserted = await db.query(
      "INSERT INTO public.vendor_locations (vendor_id, latitude, longitude, location_label) VALUES (4,0,0,'Direct write')",
    );
    assert.equal(inserted.affectedRows, 1);
  });
});

test("validates raw coordinates, saves first and moved locations with precision and label semantics", async () => {
  await asRole("authenticated", operator, async () => {
    for (const location of [null, [], {}, { latitude: 0 }, { longitude: 0 },
      { latitude: null, longitude: 0 }, { latitude: "0", longitude: 0 },
      { latitude: "NaN", longitude: 0 }, { latitude: 0, longitude: "Infinity" },
      { latitude: 90.000001, longitude: 0 }, { latitude: 0, longitude: -180.000001 },
      { latitude: 0, longitude: 0, label: null }, { latitude: 0, longitude: 0, vendor_id: 2 }]) {
      await assert.rejects(save(location), { code: "PT400" });
    }
    assert.equal((await save({ latitude: 0, longitude: 0 })).rows[0].id, 1);
    assert.deepEqual((await db.query(locationRows)).rows[0],
      { vendor_id: 1, latitude: "0.00000", longitude: "0.00000", location_label: "" });
    await save({ latitude: 90, longitude: -180, label: "Moved" });
    assert.deepEqual((await db.query(locationRows)).rows[0],
      { vendor_id: 1, latitude: "90.00000", longitude: "-180.00000", location_label: "Moved" });
    await save({ latitude: -43.123456, longitude: 172.987654 });
    await save({ latitude: -90, longitude: 180 }, 3);
  });
  assert.deepEqual((await db.query(locationRows)).rows[0],
    { vendor_id: 1, latitude: "-43.12346", longitude: "172.98765", location_label: "Moved" });
  await asRole("anon", null, async () => {
    const { rows } = await db.query(locationRows);
    assert.deepEqual(rows.map(row => row.vendor_id), [1, 2]);
    assert.equal(rows[0].location_label, "Moved");
  });
  await db.exec("ALTER TABLE public.vendor_locations DISABLE TRIGGER vendor_location_set_updated_at");
  await db.query("UPDATE public.vendor_locations SET updated_at = '2000-01-01' WHERE vendor_id = 1");
  await db.exec("ALTER TABLE public.vendor_locations ENABLE TRIGGER vendor_location_set_updated_at");
  await asRole("authenticated", operator, async () => {
    assert.equal((await db.query("UPDATE public.vendor_locations SET longitude = 1 WHERE vendor_id = 1")).affectedRows, 1);
  });
  assert.equal((await db.query("SELECT updated_at > '2000-01-01' AS advanced FROM public.vendor_locations WHERE vendor_id = 1")).rows[0].advanced, true);
});

test("rolls back Profile and hours on location failure and removes only the Location write surface", async () => {
  await db.exec("REVOKE UPDATE (latitude) ON public.vendor_locations FROM authenticated");
  await asRole("authenticated", operator, async () => {
    await assert.rejects(save({ latitude: 1, longitude: 1 }, 1, "Must roll back", monday), { code: "42501" });
  });
  assert.equal((await db.query("SELECT name FROM public.vendors WHERE id = 1")).rows[0].name, "Updated truck");
  assert.deepEqual((await db.query("SELECT * FROM public.vendor_business_hours")).rows, []);
  await db.exec("GRANT UPDATE (latitude) ON public.vendor_locations TO authenticated");
  await asRole("authenticated", operator, async () => {
    await save({ latitude: 3, longitude: 4 }, 1, "Atomic save", monday);
  });
  assert.equal((await db.query("SELECT name FROM public.vendors WHERE id = 1")).rows[0].name, "Atomic save");
  assert.equal((await db.query("SELECT vendor_id FROM public.vendor_business_hours")).rows[0].vendor_id, 1);
  await run(proposal + ".rollback.sql");
  await asRole("authenticated", operator, async () => {
    assert.deepEqual((await db.query(locationRows)).rows.map(row => row.vendor_id), [1, 2]);
    await assert.rejects(db.query("UPDATE public.vendor_locations SET longitude = 5"), { code: "42501" });
    await assert.rejects(save({ latitude: 1, longitude: 1 }), { code: "42883" });
    await db.query("SELECT public.update_vendor_profile(1,'Legacy save','Fusion','','[]',NULL)");
  });
  assert.equal((await db.query(locationRows)).rows[0].longitude, "4.00000");
});
