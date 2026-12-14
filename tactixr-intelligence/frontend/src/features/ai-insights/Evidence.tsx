import type { Evidence, Json } from "./types";
function scalar(value: Json): string {
  return value === null
    ? "null"
    : typeof value === "object"
      ? Array.isArray(value)
        ? `${value.length} items`
        : `${Object.keys(value).length} fields`
      : String(value);
}
function Value({ value }: { value: Json }) {
  if (value === null || typeof value !== "object")
    return <span className="ai-evidence-scalar">{scalar(value)}</span>;
  if (Array.isArray(value) && value.length === 0)
    return <span className="muted">Empty array</span>;
  const rows = (Array.isArray(value) ? value : [value]).filter(
    (v): v is { [key: string]: Json } =>
      v !== null && typeof v === "object" && !Array.isArray(v),
  );
  if (rows.length) {
    const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))].slice(
      0,
      6,
    );
    return (
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {columns.map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 12).map((row, i) => (
              <tr key={i}>
                {columns.map((k) => (
                  <td key={k}>{k in row ? scalar(row[k]) : "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > 12 && (
          <p className="fine muted">
            Showing 12 of {rows.length} rows. The JSON export includes the
            complete evidence.
          </p>
        )}
      </div>
    );
  }
  return (
    <p className="muted">
      {Array.isArray(value)
        ? value.slice(0, 12).map(scalar).join(" · ")
        : scalar(value)}
      {Array.isArray(value) && value.length > 12 ? " · …" : ""}
    </p>
  );
}
export default function SupportingEvidence({ items }: { items: Evidence[] }) {
  if (!items.length)
    return <p className="muted fine">No supporting evidence supplied.</p>;
  return (
    <details className="ai-evidence">
      <summary>Supporting evidence ({items.length})</summary>
      {items.map((e, i) => (
        <section key={i}>
          <b>{e.metric}</b>
          <Value value={e.value} />
          <details className="ai-source">
            <summary>Source details</summary>
            <code>{e.source_path}</code>
            {e.value !== null && typeof e.value === "object" && (
              <pre>
                {JSON.stringify(e.value, null, 2).slice(0, 12000)}
                {JSON.stringify(e.value).length > 12000
                  ? "\n… Full value is available in the report JSON."
                  : ""}
              </pre>
            )}
          </details>
        </section>
      ))}
    </details>
  );
}
