import { ChevronDown } from "lucide-react";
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

export const historyTitle = "Release history";
type Release = (typeof releases)[number];

// The manifest is newest first. Map preserves that order across series.
const series = new Map<string, Release[]>();
for (const release of releases) {
  const key = release.version.split(".").slice(0, 2).join(".");
  if (!series.has(key)) series.set(key, []);
  series.get(key)!.push(release);
}

function releaseDate(release: Release) {
  return new Date(release.date + "T00:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function Changes({ release }: { release: Release }) {
  return (
    <>
      {release.changes.map(({ title, detail }) => (
        <article key={title}>
          <strong>{title}</strong>
          <small>{detail}</small>
        </article>
      ))}
    </>
  );
}

function History() {
  return (
    <div className="releaseHistory">
      {Array.from(series, ([key, items]) => (
        <section key={key}>
          <h4>Version {key}</h4>
          {items.map((release) => (
            <details key={release.version} open={release === current}>
              <summary>
                <strong>v{release.version}</strong>
                {release === current && <span>Current</span>}
                <small>{releaseDate(release)}</small>
                <ChevronDown aria-hidden="true" />
              </summary>
              {release.shippedWith && (
                <small className="green">
                  Included in v{release.shippedWith}
                </small>
              )}
              <Changes release={release} />
            </details>
          ))}
        </section>
      ))}
    </div>
  );
}

export function ReleaseNotes({
  close,
  history = false,
}: {
  close: () => void;
  history?: boolean;
}) {
  return (
    <div className="releaseNotes">
      {history ? (
        <History />
      ) : (
        <>
          <div className="row">
            <strong className="green">Ledgers v{version}</strong>
            <small>{releaseDate(current)}</small>
          </div>
          <Changes release={current} />
        </>
      )}
      <button className="primary" onClick={close}>
        Got it
      </button>
    </div>
  );
}
