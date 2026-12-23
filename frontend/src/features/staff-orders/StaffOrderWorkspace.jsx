import { useCallback, useEffect, useRef, useState } from "react";
import useAutoRefresh from "../../hooks/useAutoRefresh";

// Mount one workspace per truck. The caller provides its scoped data source.
export default function StaffOrderWorkspace({
  view: View,
  source,
  initialOrders,
  preview = false,
  autoRefresh = false,
  list,
  onListChange,
  children,
}) {
  const [orders, setOrders] = useState(initialOrders);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const pendingWrite = useRef(null);
  const [error, setError] = useState("");
  const [unconfirmedOrders, setUnconfirmedOrders] = useState([]);
  const [attempt, setAttempt] = useState(0);

  const [accessDenied, setAccessDenied] = useState(false);

  //triggers request for latest orders
  const refresh = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);
  //Refresh every 10 seconds when the queue is available
  useAutoRefresh(
    refresh,
    10_000,
    autoRefresh && !busy && !saving && !accessDenied,
  );
  function handleAccessError(cause) {
    if (cause?.status !== 401 && cause?.status !== 403) return false;
    setAccessDenied(true);
    setOrders(undefined);
    setUnconfirmedOrders([]);
    setError(
      cause.status === 401
        ? "Sign in again to access these orders."
        : "You do not have access to this vendor’s orders.",
    );
    return true;
  }

  useEffect(() => {
    if (attempt === 0 && initialOrders !== undefined) return;
    let active = true;
    const controller = new AbortController();
    async function load() {
      setBusy(true);
      try {
        // A renewed session may trigger a read while a status update is still in flight.
        if (pendingWrite.current) await pendingWrite.current.catch(() => {});
        if (!active) return;
        const latest = await source.list(controller.signal);
        if (!Array.isArray(latest)) throw new Error("Invalid order list");
        if (active) {
          setOrders(latest);
          setUnconfirmedOrders([]);
          setError("");
          setAccessDenied(false);
        }
      } catch (cause) {
        if (!active) return;
        if (!handleAccessError(cause)) {
          setError(
            "Could not load the latest orders. Orders shown may be outdated. Refresh to try again.",
          );
        }
      } finally {
        if (active) {
          if (attempt > 0) setRevision((value) => value + 1);
          setBusy(false);
        }
      }
    }
    load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt, initialOrders, source]);

  async function updateStatus(order, next) {
    if (pendingWrite.current) return;
    setSaving(true);
    try {
      pendingWrite.current = Promise.resolve(
        source.updateStatus(order.id, next),
      );
      const saved = await pendingWrite.current;
      if (saved?.id !== order.id || saved.status !== next)
        throw new Error("Update unconfirmed");
      setOrders((previous) =>
        previous?.map((entry) =>
          entry.id === order.id ? { ...entry, ...saved } : entry,
        ),
      );
      setUnconfirmedOrders((previous) =>
        previous.filter((entry) => entry.id !== order.id),
      );
    } catch (cause) {
      if (!handleAccessError(cause)) {
        setUnconfirmedOrders((previous) =>
          previous.some((entry) => entry.id === order.id)
            ? previous
            : [...previous, order],
        );
      }
    } finally {
      pendingWrite.current = null;
      setSaving(false);
    }
  }

  return (
    <View
      orders={orders}
      preview={preview}
      list={list}
      onListChange={onListChange}
      source={source}
      revision={revision}
      onUpdate={updateStatus}
      busy={busy || saving}
      saving={saving}
      queueError={error}
      unconfirmedOrders={unconfirmedOrders}
      awaitingOrders={orders === undefined}
      onRefresh={refresh}
    >
      {children}
    </View>
  );
}
