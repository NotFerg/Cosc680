import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const operatorA = "80000000-0000-4000-8000-000000000001";
const operatorB = "80000000-0000-4000-8000-000000000002";
const customer = "80000000-0000-4000-8000-000000000003";
const createSql = "SELECT public.create_staff_menu_item($1, $2, $3, $4) AS item";
const updateSql = "SELECT public.update_staff_menu_item($1, $2, $3::jsonb) AS item";

export async function verifyStaffMenuPostgres(connect) {
  const connections = [];
  async function open(role, user) {
    const connection = await connect();
    connections.push(connection);
    await connection.query("SET statement_timeout = '12s'");
    if (role) await connection.query(role === "anon" ? "SET ROLE anon" : "SET ROLE authenticated");
    if (user) await connection.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [user]);
    return connection;
  }
  function load(path) { return readFile(new URL(path, import.meta.url), "utf8"); }
  async function check(client, query, expectedCode, params) {
    await assert.rejects(client.query(query, params), { code: expectedCode });
  }

  try {
    const owner = await open();
    const { rows: [database] } = await owner.query(
      "SELECT current_database() AS name, host(inet_server_addr()) AS host, to_regclass('public.menu_items') AS existing",
    );
    assert.match(database.name, /^chowchurch_menu_test(_[a-z0-9]+)?$/);
    assert(["127.0.0.1", "::1"].includes(database.host));
    assert.equal(database.existing, null, "Use a fresh disposable PostgreSQL database");
    await owner.query(await load("../test/fixtures/staff-menu-schema.sql"));
    await owner.query(await load("../sql/staff-menu-management.sql"));
    const [anonymous, customerConnection, a, b, noJwt] = await Promise.all([
      open("anon"), open("authenticated", customer), open("authenticated", operatorA),
      open("authenticated", operatorB), open("authenticated"),
    ]);
    const menu = "SELECT vendor_id, item_no, is_available, description FROM public.menu_items ORDER BY vendor_id, item_no";
    assert.deepEqual((await anonymous.query(menu)).rows.map(row => row.vendor_id), [1]);
    assert.equal((await anonymous.query(menu)).rows[0].is_available, false);
    assert.deepEqual((await customerConnection.query(menu)).rows.map(row => row.vendor_id), [1]);
    assert.deepEqual((await a.query(menu)).rows.map(row => row.vendor_id), [1, 3, 4]);
    assert.deepEqual((await b.query(menu)).rows.map(row => row.vendor_id), [1, 2, 2]);
    for (const [client, code, vendor] of [
      [anonymous, "42501", 1], [customerConnection, "PT403", 1], [noJwt, "PT403", 1],
      [b, "PT403", 1], [a, "PT403", 2],
    ]) {
      await check(client, createSql, code, [vendor, "Rice", "3.50", null]);
      await check(client, updateSql, code, [vendor, 1, '{"is_available":true}']);
      await check(client, "INSERT INTO public.menu_items (vendor_id, item_no, name, price_nzd) VALUES (1, 5, 'Rice', 1)", "42501");
      await check(client, "UPDATE public.menu_items SET is_available = true", "42501");
    }
    await check(a, "INSERT INTO public.menu_items (vendor_id, item_no, name, price_nzd) VALUES (1, 5, 'Rice', 1)", "42501");
    await check(a, "UPDATE public.menu_items SET is_available = true", "42501");
    console.log("PASS: public/operator RLS and direct write/RPC authorization");

    for (const [name, price] of [
      [" \t\n", "1"], [null, "1"], ["Rice", "NaN"], ["Rice", "Infinity"],
      ["Rice", "-1"], ["Rice", "1.001"], ["Rice", "1e1"], ["Rice", "21474836.48"], ["Rice", null],
    ]) {
      await check(a, createSql, "PT400", [1, name, price, null]);
    }
    for (const changes of [{}, { name: null }, { price_nzd: "4.001" }, { price_nzd: 1 },
      { description: false }, { is_available: null }, { category: "Changed" }, { item_no: 7 }]) {
      await check(a, updateSql, "PT400", [1, 1, JSON.stringify(changes)]);
    }
    await check(a, updateSql, "PT404", [1, 9, '{"name":"Different"}']);
    await check(a, createSql, "PT409", [4, "Exhausted", "0", null]);
    const maximum = await a.query(createSql, [5, "  Maximum  ", "21474836.47", null]);
    assert.deepEqual(maximum.rows[0].item, { item_no: 1, name: "Maximum", price_nzd: 21474836.47,
      description: null, is_available: true });
    const created = await a.query(createSql, [1, "  New dish  ", "0", "  Optional  "]);
    assert.deepEqual(created.rows[0].item, { item_no: 2, name: "New dish", price_nzd: 0,
      description: "Optional", is_available: true });
    const edited = await a.query(updateSql, [1, 1, '{"price_nzd":"6.20","description":null}']);
    assert.deepEqual(edited.rows[0].item, { item_no: 1, name: "Soup", price_nzd: 6.2,
      description: null, is_available: false });
    for (const next of [true, false]) {
      const saved = await a.query(updateSql, [1, 1, JSON.stringify({ is_available: next })]);
      assert.equal(saved.rows[0].item.is_available, next);
      const publicItem = (await anonymous.query(menu)).rows[0];
      assert.equal(publicItem.is_available, next);
    }
    assert.equal((await owner.query("SELECT category FROM public.menu_items WHERE vendor_id = 1 AND item_no = 1")).rows[0].category, "Existing category");
    assert.equal((await owner.query("SELECT item_no FROM public.order_items")).rows[0].item_no, 1);
    console.log("PASS: input validation, stable key and category, edits, availability, defaults and integer exhaustion");

    const parallel = await Promise.all(Array.from({ length: 6 }, () => open("authenticated", operatorA)));
    const allocations = await Promise.all(parallel.map(async (client, i) => {
      await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
      const { rows: [transaction] } = await client.query(
        "SELECT current_setting('transaction_isolation') AS isolation, pg_backend_pid() AS pid",
      );
      const { rows: [{ item }] } = await client.query(createSql, [1, "Parallel " + i, "8", null]);
      await client.query("SELECT pg_sleep(0.03)");
      await client.query("COMMIT");
      return { ...transaction, itemNo: item.item_no };
    }));
    assert.equal(new Set(allocations.map(row => row.pid)).size, 6);
    assert(allocations.every(row => row.isolation === "read committed"));
    assert.deepEqual(allocations.map(row => row.itemNo).sort((l, r) => l - r), [3, 4, 5, 6, 7, 8]);
    assert.equal((await a.query(createSql, [3, "Separate vendor", "8", null])).rows[0].item.item_no, 2);

    const { rows: [{ pid }] } = await a.query("SELECT pg_backend_pid() AS pid");
    await owner.query("BEGIN");
    await owner.query("INSERT INTO public.menu_items (vendor_id, item_no, name, price_nzd) VALUES (1, 9, 'Existing writer', 1)");
    const collision = check(a, createSql, "PT409", [1, "Conflicting writer", "1", null]);
    try {
      const observer = await open();
      let waiting = false;
      for (let attempt = 0; attempt < 50 && !waiting; attempt++) {
        const { rows: [activity] } = await observer.query(
          "SELECT wait_event_type FROM pg_stat_activity WHERE pid = $1", [pid],
        );
        waiting = activity?.wait_event_type === "Lock";
        if (!waiting) await delay(10);
      }
      assert(waiting, "Allocator should wait on the uncommitted duplicate key");
    } finally {
      await owner.query("COMMIT");
      await collision;
    }
    assert.equal((await a.query(createSql, [1, "New attempt", "1", null])).rows[0].item.item_no, 10);
    console.log("PASS: six independent Read Committed connections, per-vendor allocation and real PK collision");

    const count = (await owner.query("SELECT count(*)::integer AS n FROM public.menu_items")).rows[0].n;
    await owner.query(await load("../sql/staff-menu-management.rollback.sql"));
    await check(a, createSql, "42883", [1, "Rice", "1", null]);
    await check(a, updateSql, "42883", [1, 1, '{"is_available":true}']);
    await check(a, menu, "42501");
    const publicKeys = "SELECT vendor_id, item_no FROM public.menu_items ORDER BY vendor_id, item_no";
    assert.deepEqual((await a.query(publicKeys)).rows, (await anonymous.query(publicKeys)).rows);
    assert.equal((await owner.query("SELECT count(*)::integer AS n FROM public.menu_items")).rows[0].n, count);
    assert.equal((await anonymous.query(menu)).rows[0].is_available, false);
    console.log("PASS: rollback restores the previous read permissions and retains saved menu rows");
  } finally {
    await Promise.allSettled(connections.map(connection => connection.end()));
  }
}
