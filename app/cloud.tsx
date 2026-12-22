import { useEffect, useState, useRef, ReactNode } from "react";
import { Cloud, CloudCheck, LogOut } from "lucide-react";
import {
  CloudError,
  disableQuick,
  quickVault,
  forget,
  remember,
  request,
  unlock,
  Vault,
  type User,
} from "./vault";
import { Book, balance, sum, formatMoney } from "./ledger";
import { validate } from "./backup";
import { PasswordField } from "./password";

const message = (e: unknown) =>
  e instanceof Error ? e.message : "Could not reach the server.";
function announce() {
  localStorage.setItem("ledgers-session-change", crypto.randomUUID());
}
export function Launch() {
  return (
    <main className="launch" role="status">
      <img src="/mark.svg" alt="" width="64" height="64" />
      <strong>Ledgers</strong>
    </main>
  );
}
export function Gate({
  children,
}: {
  children: (v: Vault, leave: () => void) => ReactNode;
}) {
  const [vault, setVault] = useState<Vault>(),
    [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState("");
  function guest() {
    setVault(new Vault(null));
    setLoading(false);
  }
  function leave() {
    setVault(undefined);
    setLoading(false);
    setFailure("");
  }
  useEffect(() => {
    let live = true;
    async function start() {
      const known = localStorage.getItem("ledgers-cloud");
      try {
        const cached = known && (await quickVault().catch(() => undefined));
        if (!live) return;
        if (cached) {
          setVault(cached);
          return;
        }
        if (known && !navigator.onLine) return;
        const user = (await request("session")).user;
        if (!live) return;
        if (user) {
          setVault(new Vault(user));
          localStorage.setItem("ledgers-cloud", "yes");
        } else if (!known) guest();
      } catch (e) {
        if (!live) return;
        if (!known) guest();
        else setFailure("Reconnect to sign in, or unlock this device offline.");
      } finally {
        if (live) setLoading(false);
      }
    }
    void start();
    function changed(e: StorageEvent) {
      if (e.key === "ledgers-session-change") location.reload();
    }
    window.addEventListener("storage", changed);
    return () => {
      live = false;
      window.removeEventListener("storage", changed);
    };
  }, []);
  if (loading) return <Launch />;
  if (vault) return children(vault, leave);
  return (
    <main className="gate">
      <section className="card stack">
        <b>
          <img src="/mark.svg" alt="" />
          Ledgers
        </b>
        {failure && <small>{failure}</small>}
        <Access
          connected={(v) => {
            setVault(v);
            setFailure("");
          }}
        />
        <button onClick={guest}>Open separate device ledger</button>
      </section>
    </main>
  );
}
function RecoverySetup({ user }: { user: User }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <details
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          setCode("");
          setError("");
          e.currentTarget.querySelector("form")?.reset();
        }
      }}
    >
      <summary>Password recovery</summary>
      {code ? (
        <aside className="stack" role="status">
          <strong>Save your one-time recovery code</strong>
          <code className="recoveryCode">{code}</code>
          <small>
            Store this in a password manager. Anyone with your email and this
            code can reset your password. You won’t see the code again after
            closing.
          </small>
          <button type="button" onClick={() => setCode("")}>
            I’ve saved it
          </button>
        </aside>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            setBusy(true);
            setError("");
            try {
              const result = await request("issueRecovery", {
                expected: user.id,
                email: user.email,
                password: new FormData(form).get("password"),
              });
              form.reset();
              setCode(result.recovery!);
            } catch (err) {
              setError(message(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <small>
            Generate a one-time code now in case you forget your password. This
            replaces any previous code.
          </small>
          <PasswordField
            label="Current password"
            name="password"
            required
            autoComplete="current-password"
          />
          {error && (
            <small role="alert" className="red">
              {error}
            </small>
          )}
          <button disabled={busy}>Generate recovery code</button>
        </form>
      )}
    </details>
  );
}
export function Access({
  local,
  money = formatMoney,
  connected,
}: {
  local?: Book;
  money?: (n: number) => string;
  connected?: (v: Vault) => void;
}) {
  const [email, E] = useState(""),
    [password, P] = useState(""),
    [newAccount, N] = useState(false),
    [recover, setRecover] = useState(false),
    [recovery, setRecovery] = useState(""),
    [done, setDone] = useState(false),
    [link, L] = useState(false),
    [busy, B] = useState(false),
    [error, X] = useState("");
  async function submit(offline: boolean) {
    if (busy) return;
    X("");
    B(true);
    let signed: User | undefined;
    try {
      if (recover) {
        await request("resetPassword", { email, password, recovery });
        P("");
        setRecovery("");
        setRecover(false);
        setDone(true);
        return;
      }
      if (offline && navigator.onLine)
        throw Error("Use online sign in while connected.");
      if (
        !offline &&
        link &&
        !confirm(
          "Link the device ledger to " +
            email.trim() +
            "? This will move the existing ledger and snapshots into that account on this device and sync the current ledger.",
        )
      )
        return;
      if (!offline) await disableQuick();
      const user = offline
        ? await unlock(email, password)
        : (
            await request(newAccount ? "register" : "login", {
              email,
              password,
            })
          ).user;
      if (!user) throw Error("Sign in failed.");
      const vault = new Vault(user);
      if (!offline) {
        signed = user;
        await forget();
        await remember(user, password);
        if (local && link) await vault.link(local.revision);
        localStorage.setItem("ledgers-cloud", "yes");
        announce();
      }
      if (connected) connected(vault);
      else location.reload();
    } catch (e) {
      if (signed) {
        await forget();
        await request("logout", { expected: signed.id }).catch(() => {});
      }
      X(message(e));
    } finally {
      B(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit(false);
      }}
    >
      <h3>
        {recover ? "Reset password" : newAccount ? "Create account" : "Sign in"}
      </h3>
      {done && (
        <aside role="status">
          Password updated. Sign in again, then save a new recovery code.
        </aside>
      )}
      <label>
        Email
        <input
          required
          autoComplete="email"
          type="email"
          value={email}
          onChange={(e) => E(e.target.value)}
        />
      </label>
      {recover && (
        <>
          <small>
            Enter the code you saved under Account &amp; sync → Password
            recovery. Without it, we can’t reset your password. Your ledger and
            backups stay intact.
          </small>
          <label>
            Recovery code
            <input
              required
              autoComplete="one-time-code"
              spellCheck={false}
              value={recovery}
              onChange={(e) => setRecovery(e.target.value)}
            />
          </label>
        </>
      )}
      <PasswordField
        key={recover ? "reset" : newAccount ? "register" : "login"}
        label={recover ? "New password" : "Password"}
        minLength={12}
        maxLength={128}
        required
        placeholder="At least 12 characters"
        autoComplete={
          recover || newAccount ? "new-password" : "current-password"
        }
        value={password}
        onChange={(e) => P(e.target.value)}
      />
      {!newAccount && !recover && (
        <button
          type="button"
          className="link"
          disabled={busy}
          onClick={() => {
            setRecover(true);
            P("");
            L(false);
            X("");
            setDone(false);
          }}
        >
          Forgot password?
        </button>
      )}
      {!recover && local && !!local.revision && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={link}
              onChange={(e) => L(e.target.checked)}
            />
            Link this device ledger to an empty account
          </label>
          <small>
            {local.entries.length} entries ·{" "}
            {money(
              sum(Object.keys(local.accounts).map((a) => balance(local, a))),
            )}{" "}
            available. Download a backup first. Leave unchecked to keep these
            records separate.
          </small>
        </>
      )}
      {error && (
        <small className="red" role="alert">
          {error}
        </small>
      )}
      <button disabled={busy} className="primary">
        {busy
          ? "Please wait…"
          : recover
            ? "Reset password"
            : newAccount
              ? "Create account"
              : "Sign in"}
      </button>
      <button
        disabled={busy}
        type="button"
        onClick={() => {
          N(!recover && !newAccount);
          setRecover(false);
          setRecovery("");
          P("");
          setDone(false);
          X("");
        }}
      >
        {recover
          ? "Back to sign in"
          : newAccount
            ? "Already registered? Sign in"
            : "Create an account"}
      </button>
      {!recover && !newAccount && !local && (
        <button type="button" disabled={busy} onClick={() => submit(true)}>
          Unlock offline
        </button>
      )}
      <small>
        {recover
          ? "Resetting ends existing cloud sessions. Offline copies can still be opened on previously trusted devices."
          : "After signing in, save a recovery code under Account & sync."}
      </small>
    </form>
  );
}
type Remote = Awaited<ReturnType<typeof request>>;
type Local = Awaited<ReturnType<Vault["load"]>>;
export function useCloud(
  vault: Vault,
  b: Book,
  modal: string,
  apply: (book: Book) => void,
  leave: () => void,
  ready: string,
  restore: (book: Book) => void,
  money: (n: number) => string,
) {
  const [status, S] = useState("Checking"),
    [info, I] = useState(""),
    [history, H] = useState<Remote["history"]>([]);
  const [conflict, C] = useState<{ local: Local; remote: Remote }>();
  const [working, W] = useState(false);
  const lock = useRef(false);
  const user = vault.user;
  const [quick, setQuick] = useState(typeof user?.key === "object");
  const [quickError, setQuickError] = useState("");
  const [changing, setChanging] = useState(false);
  const view = useRef({ b, modal });
  view.current = { b, modal };
  async function sync(manual = false, backup = false) {
    if (!user || lock.current || ready) return;
    if (!navigator.onLine) {
      S("Offline");
      return;
    }
    lock.current = true;
    W(true);
    try {
      const local = await vault.load();
      if (local.book.revision !== view.current.b.revision) {
        S("Reload needed");
        I("Another tab changed this ledger. Reload before editing.");
        return;
      }
      const expected = user.id;
      const remote = await request("read", {
        expected,
        version: local.version,
      });
      H(remote.history);
      if (remote.version !== local.version) {
        if (local.dirty && local.mutation === remote.mutation) {
          await vault.acknowledge(remote.version, local);
        } else if (local.dirty || !remote.data) {
          C({ local, remote });
          S("Conflict");
          I("Two versions have changed. Choose a copy in Settings.");
          return;
        } else {
          if (!manual && view.current.modal) {
            S("Update ready");
            return;
          }
          if (view.current.b.revision !== local.book.revision) {
            S("Pending");
            return;
          }
          const updated = await vault.accept(remote, local);
          apply(updated.book);
        }
      } else if (local.dirty || (!remote.version && backup)) {
        const mutation = local.mutation || crypto.randomUUID();
        const answer = await request("write", {
          expected,
          version: local.version,
          mutation,
          book: local.book,
          preserve: local.preserve,
        });
        await vault.acknowledge(answer.version, local);
      }
      if (backup) {
        const state = await vault.load();
        if (state.dirty) throw Error("Finish syncing before backing up.");
        const answer = await request("snapshot", {
          expected,
          version: state.version,
          mutation: crypto.randomUUID(),
        });
        await vault.acknowledge(answer.version, state);
        H(
          (await request("read", { expected, version: answer.version }))
            .history,
        );
      }
      C(undefined);
      const latest = await vault.load();
      S(latest.dirty ? "Pending" : "Synced");
      I(
        latest.dirty
          ? "Saved on device. Waiting to upload."
          : "Last checked " + new Date().toLocaleTimeString(),
      );
    } catch (e) {
      if (e instanceof CloudError && [401, 403].includes(e.status)) {
        await disableQuick(user.id).catch(() => {});
        leave();
        return;
      }
      S(e instanceof CloudError && e.status === 409 ? "Conflict" : "Pending");
      I(message(e));
    } finally {
      lock.current = false;
      W(false);
    }
  }
  useEffect(() => {
    if (!user || ready) return;
    function refresh() {
      if (!document.hidden) void sync();
    }
    const timer = setTimeout(refresh, 450);
    const interval = setInterval(refresh, 45000);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [user, ready, b.revision, modal]);
  if (!user)
    return {
      status: "On device",
      quickControl: null,
      panel: null,
      pending: () => {},
    };
  const expected = user.id;
  function summary(book: Book) {
    return (
      book.entries.length +
      " entries · " +
      money(sum(Object.keys(book.accounts).map((a) => balance(book, a))))
    );
  }
  async function resolve(local: boolean) {
    if (!conflict || lock.current) return;
    if (
      !confirm(
        local
          ? "Replace the cloud ledger? Its current contents will be backed up."
          : "Use the cloud ledger? Your current contents will be saved as a local snapshot.",
      )
    )
      return;
    try {
      const state = await vault.accept(conflict.remote, conflict.local, local);
      C(undefined);
      if (!local) apply(state.book);
      else await sync(true);
    } catch (e) {
      I(message(e));
    }
  }
  async function logout() {
    if (working) return;
    try {
      if (
        (await vault.load()).dirty &&
        !confirm(
          "This device has unsynced changes. They will remain encrypted here until you sign in again. Sign out?",
        )
      )
        return;
      await disableQuick(expected);
      setQuick(false);
      await request("logout", { expected });
      await forget();
      announce();
      leave();
    } catch (e) {
      I("Sign out requires a connection. " + message(e));
    }
  }
  const quickControl = (
    <div>
      <label className="settingToggle">
        <span>
          Quick open{" "}
          <small id="quickHelp">
            Faster startup with saved entries before sync. Anyone using this
            browser can access them until sign-out or session expiry. Use on
            private devices only.
          </small>
        </span>
        <input
          type="checkbox"
          className="settingSwitch"
          aria-label="Quick open on this device"
          aria-describedby="quickHelp"
          checked={quick}
          disabled={changing}
          onChange={async (e) => {
            const enabled = e.target.checked;
            setChanging(true);
            setQuickError("");
            try {
              if (enabled) await vault.enableQuick();
              else await disableQuick(expected);
              setQuick(enabled);
            } catch (error) {
              setQuickError(message(error));
            } finally {
              setChanging(false);
            }
          }}
        />
      </label>
      {quickError && (
        <small className="red" role="alert">
          {quickError}
        </small>
      )}
    </div>
  );
  return {
    quickControl,
    status,
    pending: () => S("Pending"),
    panel: (
      <div className="stack cloud">
        <h3>{user.email}</h3>
        {quickControl}
        <RecoverySetup key={user.id} user={user} />
        <small>
          <CloudCheck />
          {status} · {info || "Your private account"}
        </small>
        {conflict && (
          <aside className="stack">
            <strong>Review changes</strong>
            <small>Device · {summary(conflict.local.book)}</small>
            {conflict.remote.data && (
              <small>
                Cloud · {summary(validate(JSON.parse(conflict.remote.data)))}
              </small>
            )}
            <button
              disabled={working || !conflict.remote.data}
              onClick={() => resolve(false)}
            >
              Use cloud copy
            </button>
            <button disabled={working} onClick={() => resolve(true)}>
              Keep device copy
            </button>
          </aside>
        )}
        <button
          className="primary"
          disabled={working}
          onClick={() => sync(true)}
        >
          <Cloud />
          Sync now
        </button>
        <button
          disabled={working || !!conflict}
          onClick={() => sync(true, true)}
        >
          Back up to cloud
        </button>
        <small>
          Automatic sync while open. Up to five cloud copies, including daily
          snapshots before changes. Restores replace the whole ledger.
        </small>
        {history.map((h) => (
          <button
            disabled={working || !!conflict}
            key={h.id}
            onClick={async () => {
              try {
                const r = await request("backup", { expected, id: h.id });
                const book = validate(JSON.parse(r.data!));
                if (
                  confirm(
                    "Restore " +
                      book.entries.length +
                      " entries from " +
                      new Date(h.at).toLocaleString() +
                      "? This will replace and sync your current ledger.",
                  )
                )
                  restore(book);
              } catch (e) {
                I(message(e));
              }
            }}
          >
            Restore · {new Date(h.at).toLocaleString()}
          </button>
        ))}
        <button disabled={working} onClick={logout}>
          <LogOut />
          Sign out
        </button>
      </div>
    ),
  };
}
