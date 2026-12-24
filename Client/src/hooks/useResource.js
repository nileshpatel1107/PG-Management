import { useCallback, useEffect, useRef, useState } from "react";

// Pass a stable loader (or null to pause). A change of loader scopes the data
// to a new request, so switching properties never shows the previous beds.
export function useResource(load) {
  const [result, setResult] = useState({});
  const latest = useRef(null);
  const active = useRef(null);

  const reload = useCallback(async () => {
    if (!load || load !== active.current) return;
    const request = Symbol();
    latest.current = request;
    setResult((previous) => ({
      load,
      data: previous.load === load ? previous.data : undefined,
      loading: true,
    }));
    try {
      const data = await load();
      if (latest.current === request) setResult({ load, data });
    } catch (error) {
      if (latest.current === request) setResult({ load, error });
    }
  }, [load]);

  useEffect(() => {
    active.current = load;
    if (load) reload();
    else setResult({});
    return () => {
      latest.current = null;
      active.current = null;
    };
  }, [load, reload]);

  const updateData = (update) => {
    setResult((previous) => ({ ...previous, data: update(previous.data) }));
  };

  const current = result.load === load ? result : { loading: !!load };
  return {
    data: current.data,
    loading: !!current.loading,
    failed: !!current.error,
    reload,
    updateData,
  };
}

const emptyList = [];

export function readList(response) {
  const items = response?.data?.data ?? response?.data ?? response;
  if (!Array.isArray(items)) throw new Error("Expected a list of records");
  return items;
}

export function useList(load) {
  const loadItems = useCallback(async () => readList(await load()), [load]);
  const result = useResource(load ? loadItems : null);
  return { ...result, data: result.data ?? emptyList };
}
