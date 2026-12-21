import releases from "./releases.json";

const current = releases[0];
export const version = current.version;
export const releaseTitle = "What’s new";

// One marker per browser, independent of financial data and account sync.
export function checkRelease() {
  const requested = location.hash === "#whats-new";
  if (requested)
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search,
    );
  try {
    const key = "ledgers-last-release";
    const previous = localStorage.getItem(key);
    if (
      previous &&
      previous.localeCompare(version, "en", { numeric: true }) >= 0
    )
      return requested;
    localStorage.setItem(key, version);
    return true;
  } catch {
    // Storage can be blocked. The Settings entry still works.
    return requested;
  }
}

export function ReleaseNotes({ close }: { close: () => void }) {
  return (
    <div className="releaseNotes">
      <div className="row">
        <strong className="green">Ledgers v{version}</strong>
        <small>
          {new Date(current.date + "T00:00:00").toLocaleDateString("en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </small>
      </div>
      {current.changes.map(({ title, detail }) => (
        <article key={title}>
          <strong>{title}</strong>
          <small>{detail}</small>
        </article>
      ))}
      <button className="primary" onClick={close}>
        Got it
      </button>
    </div>
  );
}
