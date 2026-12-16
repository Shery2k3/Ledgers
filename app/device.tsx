import { useEffect, useState } from "react";
import { Download, History, HardDrive, WifiOff } from "lucide-react";
import { Book, balance, sum, stamp } from "./ledger";
import { pack, unpack, validate } from "./backup";
import { money } from "./forms";

type Prompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};
export function useInstall() {
  const [online, setOnline] = useState(true),
    [status, setStatus] = useState("Preparing offline access…"),
    [prompt, setPrompt] = useState<Prompt>(),
    [installed, setInstalled] = useState(false),
    [standalone, setStandalone] = useState(false),
    [installNote, setInstallNote] = useState("");
  useEffect(() => {
    function connection() {
      setOnline(navigator.onLine);
    }
    function offer(e: Event) {
      e.preventDefault();
      setPrompt(e as Prompt);
    }
    function done() {
      setInstalled(true);
      setInstallNote(
        "Installation accepted. Open Ledgers from the home screen to check standalone mode.",
      );
      setPrompt(undefined);
    }
    connection();
    setStandalone(
      matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true,
    );
    window.addEventListener("online", connection);
    window.addEventListener("offline", connection);
    window.addEventListener("beforeinstallprompt", offer);
    window.addEventListener("appinstalled", done);
    if (process.env.NODE_ENV !== "production")
      setStatus("Offline access requires a production build.");
    else if (!("serviceWorker" in navigator))
      setStatus("Open the app over HTTPS for offline access.");
    else {
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((reg) => {
          function refresh() {
            if (reg.waiting && reg.active)
              setStatus("Update ready. Close all Ledgers windows and reopen.");
            else if (reg.active) setStatus("Ready offline");
            else if (!reg.installing)
              setStatus("Offline setup failed. Reload while online.");
          }
          function track() {
            reg.installing?.addEventListener("statechange", refresh);
            refresh();
          }
          reg.addEventListener("updatefound", track);
          track();
          navigator.serviceWorker.ready.then(refresh);
        })
        .catch(() =>
          setStatus("Unable to prepare offline access. Reload while online."),
        );
    }
    return () => {
      window.removeEventListener("online", connection);
      window.removeEventListener("offline", connection);
      window.removeEventListener("beforeinstallprompt", offer);
      window.removeEventListener("appinstalled", done);
    };
  }, []);
  return {
    online,
    panel: (
      <section className="stack">
        <small>
          <WifiOff />
          {status}
        </small>
        {standalone ? (
          <small>Running as an installed app</small>
        ) : (
          <small>
            Browser tab · Open the home screen icon to check installed mode.
          </small>
        )}
        {installNote && <small role="status">{installNote}</small>}
        {!standalone &&
          !installed &&
          (prompt ? (
            <button
              className="primary"
              onClick={async () => {
                try {
                  await prompt.prompt();
                  const choice = await prompt.userChoice;
                  setInstallNote(
                    choice.outcome === "accepted"
                      ? "Install requested. Look for Ledgers on your home screen or in your app drawer."
                      : "Installation dismissed.",
                  );
                } catch {
                  setInstallNote("Use the browser menu to install Ledgers.");
                } finally {
                  setPrompt(undefined);
                }
              }}
            >
              <Download />
              Install Ledgers
            </button>
          ) : (
            <small>
              Android · Chrome menu → Add to Home screen → Install. On iPhone,
              use Safari → Share → Add to Home Screen.
            </small>
          ))}
      </section>
    ),
  };
}

export type Snapshot = { date: string; label: string; book: Book };
type Props = {
  book: Book;
  load: () => Promise<Snapshot[] | undefined>;
  capture: () => Promise<unknown>;
  restore: (next: Book) => void;
};
export function Backups({ book, load, capture, restore }: Props) {
  const [items, setItems] = useState<Snapshot[]>([]),
    [password, setPassword] = useState(""),
    [pending, setPending] = useState<Book>(),
    [error, setError] = useState(""),
    [file, setFile] = useState<File>(),
    [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    setItems((await load()) || []);
  }
  useEffect(() => {
    void run(refresh);
  }, []);
  async function download() {
    const data = await pack(book, password);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([data], { type: "application/json" }),
    );
    a.download =
      "Ledgers-" +
      stamp().replace(":", "-") +
      (password ? "-encrypted" : "") +
      ".backup.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return (
    <div className="stack">
      {pending ? (
        <>
          <h3>Review backup</h3>
          <aside className="stack">
            {[
              ["Transactions", pending.entries.length],
              ["People", Object.keys(pending.people).length],
              ["Categories", pending.categories.length],
              ["Accounts", Object.keys(pending.accounts).length],
              [
                "Available balance",
                money(
                  sum(
                    Object.keys(pending.accounts).map((a) =>
                      balance(pending, a),
                    ),
                  ),
                ),
              ],
            ].map(([label, value]) => (
              <div className="row" key={label}>
                {label}
                <strong>{value}</strong>
              </div>
            ))}
          </aside>
          <small>
            This replaces all {book.entries.length} current transactions,
            accounts, categories and people on this device. A safety copy will
            be saved here first. Ledgers does not merge backups.
          </small>
          <button
            className="primary"
            onClick={() => {
              if (
                confirm(
                  "Replace this device’s ledger with the reviewed backup?",
                )
              )
                restore(pending);
            }}
          >
            Replace ledger
          </button>
          <button onClick={() => setPending(undefined)}>Cancel</button>
        </>
      ) : (
        <>
          <h3>Portable backup</h3>
          <small>
            Move the complete ledger between devices. Use the same password when
            opening an encrypted file. Lost passwords cannot be recovered.
          </small>
          <label>
            Password (optional)
            <input
              type="password"
              autoComplete="off"
              placeholder="Blank for unencrypted JSON"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <button
            disabled={busy}
            className="primary"
            onClick={() => run(download)}
          >
            <Download />
            {password ? "Download encrypted backup" : "Download backup"}
          </button>
          <label>
            Restore from file
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                setFile(e.target.files?.[0]);
                setError("");
              }}
            />
          </label>
          {file && (
            <button
              disabled={busy}
              onClick={() =>
                run(async () =>
                  setPending(await unpack(await file.text(), password)),
                )
              }
            >
              Preview backup
            </button>
          )}
          {error && (
            <small role="alert" className="red">
              {error}
            </small>
          )}
          <hr />
          <h3>On this device</h3>
          <small>
            Up to 10 copies, including one before the first edit each day.
            Clearing browser data removes these too.
          </small>
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                await capture();
                await refresh();
              })
            }
          >
            <HardDrive />
            Save local copy
          </button>
          {items.map(({ date, label, book }, i) => (
            <button
              className="line"
              key={i}
              disabled={busy}
              onClick={() => run(async () => setPending(validate(book)))}
            >
              <History />
              <div>
                {i === 0 ? "Latest · " : ""}
                {label}
                <small>
                  {date.replace("T", " ")} · {book.entries.length} entries
                </small>
              </div>
              Review
            </button>
          ))}
        </>
      )}
    </div>
  );
}
