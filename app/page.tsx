"use client";
import { QuickAdd } from "./quick/QuickAdd";
import { Zap } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { Vault } from "./vault";
import { Gate, Access, useCloud, Launch } from "./cloud";
import {
  LayoutGrid,
  Users,
  ArrowLeftRight,
  Settings2,
  Wallet,
  Plus,
  X,
  ArrowDownLeft,
  ArrowUpRight,
  FileUp,
  FileDown,
  ChevronRight,
  ReceiptText,
  CreditCard,
  Banknote,
  Split,
  Database,
  Search,
  Cloud,
  HardDriveDownload,
  Eye,
  EyeOff,
  Pencil,
  Repeat2,
  ChartPie,
} from "lucide-react";
import { Person, ExportStatement } from "./person";
import { editPerson, deletePerson, personHistory } from "./statement";
import { ExportTransactions } from "./exportTransactions";
import {
  checkRelease,
  ReleaseNotes,
  releaseTitle,
  historyTitle,
  version,
} from "./releaseNotes";
import { Landscape } from "./landscape";
import {
  DeviceChoices,
  usePreferences,
  AccountPreferences,
  CategoryList,
} from "./preferences";
import { Analytics } from "./analytics";

import { Choice } from "./forms";
import { Correction } from "./correction";
import { Badge, CategoryFields } from "./categories";
import {
  Book,
  Entry,
  initial,
  normalizeImports,
  signedImport,
  activityAmount,
  settlementSummary,
  position,
  balance,
  sum,
  dues,
  stamp,
  name,
  parse,
  repeatable,
  transferred,
  formatMoney,
} from "./ledger";
import { Add, Payment, SettleAll } from "./forms";
import { Importer } from "./import";
import { Backups, useInstall } from "./device";
const tabs = ["Overview", "Activity", "People", "Accounts", "Analytics"];
const day = (s: string) =>
  new Date(s).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export default function Page() {
  return (
    <Gate>
      {(vault, leave) => (
        <Ledger key={vault.user?.id || "local"} vault={vault} leave={leave} />
      )}
    </Gate>
  );
}
function Ledger({ vault, leave }: { vault: Vault; leave: () => void }) {
  const busy = useRef(false);
  const device = useInstall(busy);
  const [resetText, setResetText] = useState("");
  const [b, set] = useState(initial),
    [ready, R] = useState("Loading…"),
    [tab, T] = useState(0),
    [modal, M] = useState(""),
    [friend, F] = useState(""),
    [kind, K] = useState("Expense"),
    [id, I] = useState(""),
    [dir, D] = useState(1),
    [edit, E] = useState(""),
    [query, Q] = useState(""),
    [hidden, H] = useState(false),
    [undo, U] = useState<Book | null>(null),
    [archived, A] = useState(false);
  const choices = usePreferences(vault, b);
  const { money } = choices;
  const dialog = useRef<HTMLDialogElement>(null);
  const checkedRelease = useRef(false);
  useEffect(() => {
    if (ready || !choices.loaded || checkedRelease.current) return;
    checkedRelease.current = true;
    if (checkRelease()) M(releaseTitle);
  }, [ready, choices.loaded]);
  useEffect(() => {
    vault
      .open()
      .then((x) => {
        set(x.book);
        R("");
      })
      .catch(() =>
        R(
          "Unable to open this ledger. Reconnect and reload. Keep your browser data intact.",
        ),
      );
  }, []);
  useEffect(() => {
    if (modal) {
      dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
    } else dialog.current?.close();
  }, [modal]);
  async function save(
    next: Book,
    restore = false,
    replacing = false,
    reset = false,
    renamed?: string,
  ) {
    if (busy.current) return;
    busy.current = true;
    try {
      const updated = { ...normalizeImports(next), revision: b.revision + 1 };
      await vault.save(b.revision, updated, reset, replacing);
      if (renamed) choices.rename(modal, edit, renamed);
      cloud.pending();
      set(updated);
      if (friend && !Object.hasOwn(updated.people, friend))
        F(modal === "Person" && renamed ? renamed : "");
      U(restore || reset ? null : b);
      if (reset) {
        setResetText("");
        Q("");
        F("");
        T(0);
        I("");
        E("");
        A(false);
        H(false);
        K("Expense");
      }
      M("");
      if (restore || replacing) {
        F("");
        T(0);
      }
    } catch (e) {
      alert("Could not save. " + String(e));
    } finally {
      busy.current = false;
    }
  }
  const [scope, setScope] = useState("All");
  const [limit, setLimit] = useState(40);
  const cloud = useCloud(
    vault,
    b,
    modal,
    (book) => {
      set(book);
      U(null);
    },
    leave,
    ready,
    (book) => save(book, false, true),
    money,
  );

  if (!choices.loaded || ready === "Loading…") return <Launch />;
  if (ready)
    return (
      <main>
        {ready}
        <button onClick={() => location.reload()}>Retry</button>
      </main>
    );
  const accounts = choices.accounts,
    people = Object.keys(b.people);
  const { cash, owed, owe, net } = position(b);
  const entries = [...b.entries]
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date));
  const month = entries.filter((e) => e.date.startsWith(stamp().slice(0, 7)));
  const spending = sum(month.map((e) => e.spend)),
    income = sum(month.map((e) => e.income));
  const item = entries.find((e) => e.id === id);
  const repeating =
    modal === "New transaction" && item && repeatable(item) ? item : undefined;
  function closeDialog() {
    M(repeating ? "Transaction" : "");
  }
  const locked = entries.some((e) => e.payments?.[id]);
  const fmt = (n: number) => (hidden ? "••••" : money(n));
  const activityMoney = (e: Entry, absolute = false) => {
    const amount = activityAmount(e);
    if (e.kind === "Offset" && amount % 100 && !hidden)
      return formatMoney(amount, true);
    return fmt(absolute || e.kind === "Friend paid" ? Math.abs(amount) : amount);
  };
  function go(i: number, p = "") {
    setScope("All");
    setLimit(40);
    window.scrollTo(0, 0);
    T(i);
    F(p);
    Q("");
    M("");
  }
  function add(k = "Expense") {
    I("");
    K(k);
    M("New transaction");
  }
  function pay(d: number, key = "") {
    I(key);
    D(d);
    M("Settle up");
  }
  function manage(type: string, key = "") {
    E(key);
    M(type);
  }
  function setup(data: FormData) {
    try {
      const key = name(String(data.get("name")));
      const keys =
        modal === "Account"
          ? accounts
          : modal === "Person"
            ? people
            : b.categories;
      if (keys.some((x) => x !== edit && x.toLowerCase() === key.toLowerCase()))
        throw Error(
          modal === "Category" &&
            choices.deleted.some((c) => c.toLowerCase() === key.toLowerCase())
            ? "Restore this category under Organize."
            : "Name already in use.",
        );
      if (modal === "Category") {
        const styles = { ...b.styles };
        if (edit) delete styles[edit];
        styles[key] = {
          icon: String(data.get("icon")),
          color: String(data.get("color")),
        };
        return save(
          {
            ...b,
            styles,
            categories: edit
              ? keys.map((x) => (x === edit ? key : x))
              : [...keys, key],
            entries: edit
              ? b.entries.map((e) =>
                  e.category === edit ? { ...e, category: key } : e,
                )
              : b.entries,
          },
          false,
          false,
          false,
          key,
        );
      }
      if (modal === "Person")
        return edit
          ? save(
              editPerson(b, edit, key, data.has("regular")),
              false,
              false,
              false,
              key,
            )
          : save({ ...b, people: { ...b.people, [key]: true } });
      const opening = parse(String(data.get("amount") || 0), true);
      const updated = { ...b.accounts, [key]: opening };
      if (edit && edit !== key) delete updated[edit];
      save(
        {
          ...b,
          accounts: updated,
          entries: edit
            ? b.entries.map((e) => ({
                ...e,
                account: e.account === edit ? key : e.account,
                to: e.to === edit ? key : e.to,
              }))
            : b.entries,
        },
        false,
        false,
        false,
        key,
      );
    } catch (e) {
      alert(String(e));
    }
  }
  function activity(list: Entry[]) {
    return list.length ? (
      list.map((e) => {
        const offset = e.kind === "Offset";
        const covered = e.kind === "Friend paid";
        const Icon =
          e.kind === "Transfer" || offset
            ? ArrowLeftRight
            : e.cash > 0
              ? ArrowDownLeft
              : ReceiptText;
        const amount = activityAmount(e);
        const positive = amount > 0 && !offset;
        return (
          <button
            className="line"
            key={e.id}
            onClick={() => {
              I(e.id);
              M("Transaction");
            }}
          >
            {e.category ? (
              <Badge book={b} category={e.category} />
            ) : (
              <i className={positive ? "mint" : ""}>
                <Icon />
              </i>
            )}
            <div>
              {e.title}
              <small>
                {day(e.date)} ·{" "}
                {e.archive
                  ? (e.historyAccount ?? e.source?.[4])
                  : offset
                    ? "Mutual debts"
                    : e.kind === "Transfer" && e.spend
                      ? "Transfer incl. fee"
                      : e.category || e.kind}
              </small>
            </div>
            <strong className={e.archive ? "muted" : positive ? "green" : ""}>
              {activityMoney(e)}
              <small>
                {e.archive
                  ? "Archived"
                  : offset
                    ? "No cash moved"
                    : covered
                      ? Object.keys(e.debts)[0] + " paid"
                      : e.kind === "Shared"
                        ? "Mine " + fmt(e.spend)
                        : e.account || e.kind}
              </small>
            </strong>
          </button>
        );
      })
    ) : (
      <div className="empty">
        <i>
          <ReceiptText />
        </i>
        <h3>{query ? "No matches" : "No transactions yet"}</h3>
        <small>
          {query ? "Try another search." : "Add your first expense or income."}
        </small>
        {!query && <button onClick={() => add()}>Add a transaction</button>}
      </div>
    );
  }
  function friends() {
    const shown = people.filter(
      (p) => archived || b.people[p] || dues(b, p).length,
    );
    return (
      <>
        {shown.map((p) => {
          const { receive: a, owe: c, open } = settlementSummary(b, p);
          return (
            <button className="line" key={p} onClick={() => go(2, p)}>
              <i className="mint">{p[0].toUpperCase()}</i>
              <div>
                {p}
                <small>{open.length} outstanding</small>
              </div>
              <strong className={a < c ? "red" : "green"}>
                {a === c ? (a ? "Even" : "Settled") : fmt(a - c)}
              </strong>
              <ChevronRight />
            </button>
          );
        })}
        {!shown.length && (
          <small>No active balances. Add someone to split a bill.</small>
        )}
        <button className="link" onClick={() => manage("Person")}>
          <Plus /> Add person
        </button>
      </>
    );
  }
  function accountList() {
    return accounts.map((a) => (
      <button key={a} className="line" onClick={() => manage("Account", a)}>
        <i className={a === "Cash" ? "mint" : "purple"}>
          {a === "Cash" ? <Banknote /> : <CreditCard />}
        </i>
        <div>{a}</div>
        <strong>{fmt(balance(b, a))}</strong>
        <ChevronRight />
      </button>
    ));
  }
  const props = { b, save };
  return (
    <DeviceChoices.Provider value={choices}>
      <header inert={device.updating}>
        <div>
          <b>
            <img src="/mark.svg" alt="" /> Ledgers
          </b>
          <nav aria-label="Main">
            {tabs.map((t, i) => {
              const Icon = [
                LayoutGrid,
                ArrowLeftRight,
                Users,
                Wallet,
                ChartPie,
              ][i];
              return (
                <button
                  aria-current={tab === i ? "page" : undefined}
                  className={tab === i ? "active" : ""}
                  key={t}
                  onClick={() => go(i)}
                >
                  <Icon />
                  {t}
                </button>
              );
            })}
          </nav>
          <div className="row">
            <small>
              <Database /> {device.online ? cloud.status : "Offline"}
            </small>
            <button aria-label="Settings" onClick={() => M("Settings")}>
              <Settings2 />
            </button>
          </div>
        </div>
      </header>
      <main inert={device.updating}>
        {!modal && device.updateNotice}
        {choices.warning && <aside role="alert">{choices.warning}</aside>}
        {location.hostname === "127.0.0.1" &&
          [
            "3002",
            "3003",
            "3004",
            "3005",
            "3006",
            "3007",
            "3008",
            "3009",
            "3010",
            "3011",
            "3012",
          ].includes(location.port) && (
            <aside>
              Local review · Disposable accounts. Use sample data only.
            </aside>
          )}
        <div
          className={tab === 0 ? "row heading overviewHeading" : "row heading"}
        >
          <div>
            <small>
              {friend ? (
                <button className="link" onClick={() => go(2)}>
                  ← People
                </button>
              ) : (
                new Date().toLocaleDateString("en-GB", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })
              )}
            </small>
            <h1>{friend || tabs[tab]}</h1>
          </div>
          {tab === 0 && (
            <button
              className="exportAction"
              onClick={() => M("Export transactions")}
            >
              <FileDown />
              Export
            </button>
          )}
          <div className="quickActions">
            {tab === 0 && (
              <button
                className="primary quickLaunch"
                onClick={() => M("Quick Add")}
              >
                <Zap />
                Quick Add
              </button>
            )}
            {friend && (
              <button onClick={() => M("Export PDF")}>
                <FileDown />
                Export PDF
              </button>
            )}
            <button
              className={tab === 0 ? "manualLaunch" : "primary"}
              aria-label={friend ? "Add debt" : "Add transaction"}
              onClick={() => add(friend ? "Opening debt" : "Expense")}
            >
              <Plus />
              {friend ? (
                "Add debt"
              ) : tab === 0 ? (
                <>
                  Add<span>transaction</span>
                </>
              ) : (
                "Add transaction"
              )}
            </button>
            {tab === 0 && (
              <button
                className="splitLaunch"
                aria-label="Split a bill"
                onClick={() => add("Shared")}
              >
                <Split />
                Split<span>a bill</span>
              </button>
            )}
          </div>
        </div>
        {undo && (
          <div className="notice">
            {!undo.imported && b.imported
              ? "Migration complete"
              : "Changes saved"}
            <button onClick={() => save(undo, true)}>Undo</button>
            <button aria-label="Dismiss" onClick={() => U(null)}>
              <X />
            </button>
          </div>
        )}
        {tab === 0 && (
          <>
            <section className="grid">
              <div className="card hero">
                <Landscape />
                <div className="row">
                  <span>Available balance</span>
                  <button
                    aria-label={hidden ? "Show balances" : "Hide balances"}
                    onClick={() => H(!hidden)}
                  >
                    {hidden ? <EyeOff /> : <Eye />}
                  </button>
                </div>
                <h2>{fmt(cash)}</h2>
                <small>Net position · {fmt(net)}</small>
                <div className="metrics">
                  {["Owed to you", "You owe"].map((x, i) => (
                    <button key={x} onClick={() => go(2)}>
                      <small>
                        {i ? (
                          <ArrowUpRight className="red" />
                        ) : (
                          <ArrowDownLeft className="green" />
                        )}
                        {x}
                      </small>
                      {fmt(i ? owe : owed)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="card monthly">
                <div className="row">
                  <h3>This month</h3>
                  <small>
                    {new Date().toLocaleDateString("en-GB", {
                      month: "short",
                      year: "numeric",
                    })}
                  </small>
                </div>
                {["Spending", "Income"].map((x, i) => (
                  <div className="line" key={x}>
                    <i className={i ? "mint" : "peach"}>
                      {i ? <ArrowDownLeft /> : <ArrowUpRight />}
                    </i>
                    <div>{x}</div>
                    <div className="track" aria-hidden>
                      <div
                        style={{
                          width: hidden
                            ? "0"
                            : (100 * (i ? income : spending)) /
                                Math.max(1, spending, income) +
                              "%",
                        }}
                      />
                    </div>
                    <strong>{fmt(i ? income : spending)}</strong>
                  </div>
                ))}
                <div className="row monthEnd">
                  <span>
                    Net{" "}
                    <strong className={income < spending ? "red" : "green"}>
                      {fmt(income - spending)}
                    </strong>
                  </span>
                  <button className="link" onClick={() => go(4)}>
                    View analytics <ChevronRight />
                  </button>
                </div>
              </div>
            </section>
            <section className="grid">
              <div className="card">
                <div className="row">
                  <h3>Recent activity</h3>
                  <button className="link" onClick={() => go(1)}>
                    View all <ChevronRight />
                  </button>
                </div>
                {activity(entries.slice(0, 6))}
              </div>
              <div className="stack overviewSide">
                <div className="card">
                  <div className="row">
                    <h3>Accounts</h3>
                    <button
                      aria-label="Add account"
                      onClick={() => manage("Account")}
                    >
                      <Plus />
                    </button>
                  </div>
                  {accountList()}
                </div>
                {!b.imported ? (
                  <button
                    className="card line import"
                    onClick={() => M("MyMoney setup")}
                  >
                    <i className="mint">
                      <FileUp />
                    </i>
                    <div>
                      Import MyMoney CSV
                      <small>Preview before importing</small>
                    </div>
                    <ChevronRight />
                  </button>
                ) : (
                  <div className="card">
                    <h3>People</h3>
                    {friends()}
                  </div>
                )}
              </div>
            </section>
          </>
        )}
        {tab === 4 && (
          <Analytics
            entries={entries}
            book={b}
            fmt={fmt}
            open={(e) => {
              I(e.id);
              M("Transaction");
            }}
          />
        )}
        {tab === 1 && (
          <div className="card activityPanel">
            <div className="search">
              <Search />
              <input
                aria-label="Search activity"
                type="search"
                placeholder="Search notes, amount, date or person"
                value={query}
                onChange={(e) => {
                  Q(e.target.value);
                  setLimit(40);
                }}
              />
            </div>
            <Choice
              items={["All", "Expenses", "Income", "Imported", "Archived"]}
              value={scope}
              set={(s) => {
                setScope(s);
                setLimit(40);
              }}
            />
            {(() => {
              const filtered = entries.filter(
                (e) =>
                  (scope === "All" ||
                    (scope === "Expenses" && e.spend > 0) ||
                    (scope === "Income" && e.income > 0) ||
                    (scope === "Imported" && !!e.source) ||
                    (scope === "Archived" && e.archive)) &&
                  [
                    e.title,
                    e.historyAccount,
                    activityMoney(e, true).replaceAll(",", ""),
                    e.category,
                    e.date,
                    e.account,
                    e.kind,
                    ...Object.keys(e.debts),
                    ...(e.source || []),
                  ]
                    .join(" ")
                    .toLowerCase()
                    .includes(query.trim().toLowerCase().replaceAll(",", "")),
              );
              return (
                <>
                  <div className="row results">
                    <small>
                      {filtered.length}{" "}
                      {filtered.length === 1 ? "entry" : "entries"}
                    </small>
                    {filtered.length > 0 && (query || scope !== "All") && (
                      <button
                        className="link"
                        onClick={() => {
                          Q("");
                          setScope("All");
                          setLimit(40);
                        }}
                      >
                        Clear filters
                      </button>
                    )}
                  </div>
                  {filtered.length ? (
                    activity(filtered.slice(0, limit))
                  ) : (
                    <div className="empty">
                      No matching entries
                      <button
                        onClick={() => {
                          Q("");
                          setScope("All");
                        }}
                      >
                        Clear filters
                      </button>
                    </div>
                  )}
                  {filtered.length > limit && (
                    <button
                      className="wide"
                      onClick={() => setLimit(limit + 60)}
                    >
                      Show more
                    </button>
                  )}
                </>
              );
            })()}
          </div>
        )}
        {tab === 3 && (
          <section className="grid">
            <div className="card">
              <div className="row">
                <h3>Available balance</h3>
                <strong>{fmt(cash)}</strong>
              </div>
              {accountList()}
              <button className="link" onClick={() => manage("Account")}>
                + Add account
              </button>
              <AccountPreferences />
            </div>
            <CategoryList book={b} edit={(c) => manage("Category", c)} />
          </section>
        )}
        {tab === 2 &&
          (!friend ? (
            <div className="card people">
              <div className="pair">
                <div>
                  <small>Owed to you</small>
                  <strong className="green">{fmt(owed)}</strong>
                </div>
                <div>
                  <small>You owe</small>
                  <strong className="red">{fmt(owe)}</strong>
                </div>
              </div>
              {friends()}
              <label className="check">
                <input
                  type="checkbox"
                  checked={archived}
                  onChange={() => A(!archived)}
                />
                Include settled one-time people
              </label>
            </div>
          ) : (
            <Person
              key={friend}
              book={b}
              person={friend}
              entries={entries}
              fmt={fmt}
              day={day}
              pay={pay}
              settleAll={() => M("Settle all")}
              view={(key) => {
                I(key);
                M("Transaction");
              }}
              edit={() => manage("Person", friend)}
              paid={() => add("Friend paid")}
            />
          ))}
      </main>
      <dialog
        inert={device.updating}
        ref={dialog}
        aria-labelledby="dialog-title"
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
      >
        <div className="row top">
          <h3 id="dialog-title">
            {modal === "Person" && edit ? "Edit person" : modal}
          </h3>
          <button aria-label="Close" onClick={closeDialog}>
            <X />
          </button>
        </div>
        {(modal === releaseTitle || modal === historyTitle) && (
          <ReleaseNotes history={modal === historyTitle} close={() => M("")} />
        )}
        {modal === "Export transactions" && (
          <ExportTransactions book={b} hidden={hidden} close={() => M("")} />
        )}
        {modal === "Export PDF" && (
          <ExportStatement book={b} person={friend} close={() => M("")} />
        )}
        {modal === "Settings" && (
          <div className="settings">
            <div className="settingGroup">
              {cloud.quickControl || (
                <div className="settingToggle">
                  <span>
                    Quick open
                    <small>
                      Device ledgers open immediately. Sign in to manage quick
                      open for a synced ledger.
                    </small>
                  </span>
                  <strong className="green">Automatic</strong>
                </div>
              )}
              <label className="settingToggle">
                <span>
                  Show paisa
                  <small id="paisaHelp">
                    {choices.showPaisa
                      ? "Two decimal places, e.g. Rs 125.80"
                      : "Rounded to whole rupees, e.g. Rs 126"}
                  </small>
                </span>
                <input
                  type="checkbox"
                  className="settingSwitch"
                  aria-label="Show paisa"
                  aria-describedby="paisaHelp"
                  checked={choices.showPaisa}
                  onChange={(e) =>
                    choices.update({ showPaisa: e.target.checked })
                  }
                />
              </label>
            </div>
            <div className="settingGroup">
              <button onClick={() => M("Account & sync")}>
                <Cloud />
                {vault.user ? "Account & sync" : "Sign in or create account"}
                <ChevronRight />
              </button>
              <button onClick={() => go(3)}>
                <Wallet /> Accounts and categories <ChevronRight />
              </button>
              <button onClick={() => M("Backup & restore")}>
                <HardDriveDownload /> Backup &amp; restore <ChevronRight />
              </button>
              {!b.imported && (
                <button onClick={() => M("MyMoney setup")}>
                  <FileUp /> Import MyMoney CSV <ChevronRight />
                </button>
              )}
              <button onClick={() => M(historyTitle)}>
                <ReceiptText /> {releaseTitle}{" "}
                <small className="releaseVersion">v{version}</small>
                <ChevronRight />
              </button>
            </div>
            <section>
              {device.panel}
              <small>
                {vault.user
                  ? "Clearing browser storage can remove unsynced data."
                  : "Saved only in this browser. Clearing site data removes your ledger."}
              </small>
            </section>
            <button
              className="red"
              onClick={() => {
                setResetText("");
                M("Reset data");
              }}
            >
              Reset data
            </button>
          </div>
        )}
        {modal === "Account & sync" &&
          (cloud.panel || <Access local={b} money={money} />)}
        {modal === "Reset data" && (
          <div className="stack">
            <strong>
              {vault.user
                ? "Reset the synced ledger on all devices?"
                : "Erase the entire ledger on this device?"}
            </strong>
            <small>
              This removes {b.entries.length} transactions, all people,
              balances, custom categories and local snapshots. MyMoney setup
              will reopen. Downloaded files and the offline app stay intact.
            </small>
            <button onClick={() => M("Backup & restore")}>Back up first</button>
            <label>
              Type RESET to confirm
              <input
                autoComplete="off"
                value={resetText}
                onChange={(e) => setResetText(e.target.value)}
              />
            </label>
            <button
              className="red"
              disabled={resetText !== "RESET"}
              onClick={() => {
                if (
                  resetText === "RESET" &&
                  confirm(
                    "Reset this ledger and its local snapshots? If signed in, this will sync to all devices. Cloud backups are retained.",
                  )
                )
                  void save(initial, false, false, true);
              }}
            >
              Erase all data
            </button>
            <button onClick={() => M("Settings")}>Cancel</button>
          </div>
        )}
        {modal === "Backup & restore" && (
          <Backups
            book={b}
            load={async () => (await vault.load()).history}
            capture={() => vault.capture(b.revision)}
            restore={(next) => save(next, false, true)}
          />
        )}
        {modal === "MyMoney setup" && <Importer {...props} />}
        {modal === "Edit transaction" && item?.source && (
          <Correction {...props} old={item} />
        )}
        {modal === "Edit transaction" && item?.payments && (
          <Payment
            {...props}
            old={item}
            p={Object.keys(item.debts)[0]}
            id=""
            dir={Math.sign(item.cash)}
          />
        )}
        {(modal === "New transaction" ||
          (modal === "Edit transaction" &&
            !item?.source &&
            !item?.payments)) && (
          <Add
            {...props}
            friend={friend}
            initialKind={kind}
            repeat={repeating}
            setupAccount={() => manage("Account")}
            old={modal === "Edit transaction" ? item : undefined}
          />
        )}
        {modal === "Quick Add" && (
          <QuickAdd {...props} owner={vault.user?.id} manual={() => add()} />
        )}
        {modal === "Settle all" && (
          <SettleAll {...props} p={friend} hidden={hidden} />
        )}
        {modal === "Settle up" && (
          <Payment {...props} p={friend} id={id} dir={dir} />
        )}
        {modal === "Transaction" && item && (
          <div className="stack">
            <h3 className="row">
              {item.title}
              {item.category && <Badge book={b} category={item.category} />}
            </h3>
            <small>
              {item.date.replace("T", " ")} · {item.kind} · {item.category}
            </small>
            {item.source && (
              <aside className="stack">
                <div className="row">
                  {item.historyAccount ?? item.source[4]}
                  <strong>{fmt(signedImport(item))}</strong>
                </div>
                <small>
                  {item.archive
                    ? "Archived · excluded from personal reports"
                    : "Imported"}{" "}
                  · {item.cash ? "Included in balance" : "History only"}
                </small>
                <details>
                  <summary>Original CSV entry</summary>
                  <small>
                    {item.source
                      .map((v, i) => (i === 2 ? fmt(parse(v)) : v))
                      .join(" · ")}
                  </small>
                </details>
              </aside>
            )}
            {item.kind === "Transfer" && item.spend > 0 ? (
              <aside className="stack">
                <div>
                  {item.account} paid {formatMoney(-item.cash, true)}
                </div>
                <div>
                  {item.to} received {formatMoney(transferred(item), true)}
                </div>
                <small>Transfer fee {formatMoney(item.spend, true)}</small>
              </aside>
            ) : (
              item.account && (
                <div>
                  {item.account} {money(item.cash)} {item.to && " → " + item.to}
                </div>
              )
            )}
            {item.kind === "Offset" ? (
              <div>
                Both debts fell by {activityMoney(item)}. No cash moved.
              </div>
            ) : (
              <div>
                Personal spend {money(item.spend)} · Income {money(item.income)}
              </div>
            )}
            {Object.entries(item.debts).map(([p, n]) => (
              <button key={p} onClick={() => go(2, p)}>
                {p} {item.kind !== "Offset" && money(n)}
              </button>
            ))}
            {Object.entries(item.payments || {}).map(([key, n]) => (
              <small key={key}>
                {entries.find((e) => e.id === key)?.title} · {money(n)}
              </small>
            ))}
            {item.overpayment && (
              <small>
                Overpayment · {item.overpayment < 0 ? "You owe" : "They owe"}{" "}
                {money(Math.abs(item.overpayment))}
              </small>
            )}
            <div className="row">
              <button className="primary" onClick={() => M("Edit transaction")}>
                <Pencil />
                Edit
              </button>
              {repeatable(item) && (
                <button onClick={() => M("New transaction")}>
                  <Repeat2 />
                  Repeat
                </button>
              )}
            </div>
            {locked ? (
              <small>
                Linked payments must remain covered. Remove them before deleting
                the entry.
              </small>
            ) : (
              <>
                <button
                  className="red"
                  onClick={() =>
                    confirm("Remove this entry and reverse its effects?") &&
                    save({
                      ...b,
                      entries: b.entries.filter((e) => e.id !== id),
                    })
                  }
                >
                  Delete entry
                </button>
              </>
            )}
          </div>
        )}
        {["Account", "Category", "Person"].includes(modal) && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setup(new FormData(e.currentTarget));
            }}
          >
            {modal === "Category" ? (
              <CategoryFields book={b} edit={edit} />
            ) : (
              <label>
                Name
                <input required name="name" defaultValue={edit} />
              </label>
            )}
            {modal === "Account" && (
              <label>
                Opening balance
                <input
                  name="amount"
                  inputMode="decimal"
                  defaultValue={(b.accounts[edit] || 0) / 100}
                />
              </label>
            )}
            {modal === "Person" && edit && (
              <label className="check">
                <input
                  type="checkbox"
                  name="regular"
                  defaultChecked={b.people[edit]}
                />
                <span>Keep in People when settled</span>
              </label>
            )}
            <button className="primary">Save</button>
            {modal === "Person" &&
              edit &&
              (personHistory(b.entries, edit).length ? (
                <small>
                  People with linked entries can’t be deleted. Uncheck the box
                  to hide them once settled.
                </small>
              ) : (
                <button
                  type="button"
                  className="red"
                  onClick={() => {
                    if (confirm("Delete " + edit + " from People?"))
                      void save(deletePerson(b, edit));
                  }}
                >
                  Delete person
                </button>
              ))}
          </form>
        )}
      </dialog>
    </DeviceChoices.Provider>
  );
}
