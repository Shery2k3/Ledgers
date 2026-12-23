import { createContext, useContext, useState, useEffect, useRef } from "react";
import Dexie from "dexie";
import { formatMoney, type Book } from "./ledger";
import type { Vault } from "./vault";
import { Badge } from "./categories";
import { ArrowUp, ArrowDown, Trash2, Pencil } from "lucide-react";

type Preferences = {
  useLast?: boolean;
  showPaisa?: boolean;
  primary: string;
  order: string[];
  removed: string[];
  budgets: Record<string, number>;
};
const defaults: Preferences = {
  primary: "",
  order: [],
  removed: [],
  budgets: {},
};
// This database never participates in ledger saves, backups or sync.
const db = new Dexie("LedgersDevicePreferences");
db.version(1).stores({ preferences: "" });
const table = db.table<
  Awaited<ReturnType<typeof Vault.prototype.packPreferences<Preferences>>>,
  string
>("preferences");

export function usePreferences(vault: Vault, book: Book) {
  const [prefs, set] = useState(defaults);
  const [loaded, ready] = useState(false);
  const [warning, warn] = useState("");
  const latest = useRef(defaults);
  const queue = useRef(Promise.resolve());
  const key = vault.user ? "user:" + vault.user.id : "guest";
  useEffect(() => {
    let active = true;
    async function load() {
      const row = await table.get(key);
      if (!row) return;
      const value = await vault.unpackPreferences(row);
      if (active) {
        latest.current = value;
        set(value);
      }
    }
    load()
      .catch(() => {
        if (active) warn("Could not load device preferences. Using defaults.");
      })
      .finally(() => {
        if (active) ready(true);
      });
    return () => {
      active = false;
    };
  }, [vault, key]);
  function update(change: Partial<Preferences>) {
    const next = { ...latest.current, ...change };
    latest.current = next;
    set(next);
    queue.current = queue.current
      .then(async () => {
        const data = await vault.packPreferences(next);
        await table.put(data, key);
        warn("");
      })
      .catch(() =>
        warn("Could not save preferences. Changes apply only until reload."),
      );
  }
  const names = Object.keys(book.accounts);
  const primary =
    [prefs.primary, "Card"].find((n) => names.includes(n)) || names[0];
  const accounts = [primary, ...names.filter((n) => n !== primary)];
  const ordered = [...new Set([...prefs.order, ...book.categories])].filter(
    (c) => book.categories.includes(c),
  );
  const visible = ordered.filter((c) => !prefs.removed.includes(c));
  const categories = visible.length ? visible : ordered.slice(0, 1);
  const deleted = ordered.filter((c) => !categories.includes(c));
  function rename(type: string, old: string, next: string) {
    if (!old || old === next) return;
    if (type === "Account" && primary === old) update({ primary: next });
    if (type === "Category") {
      const budgets = { ...prefs.budgets };
      if (Object.hasOwn(budgets, old)) {
        budgets[next] = budgets[old];
        delete budgets[old];
      }
      update({
        order: ordered.map((c) => (c === old ? next : c)),
        removed: deleted.filter((c) => c !== next),
        budgets,
      });
    }
  }
  return {
    useLast: !!prefs.useLast,
    showPaisa: !!prefs.showPaisa,
    money: (n: number) => formatMoney(n, prefs.showPaisa),
    loaded,
    warning,
    accounts,
    categories,
    deleted,
    budgets: prefs.budgets,
    update,
    rename,
  };
}
export const DeviceChoices = createContext<ReturnType<
  typeof usePreferences
> | null>(null);
export function useChoices() {
  const value = useContext(DeviceChoices);
  if (!value) throw Error("Missing device preferences");
  return value;
}
export function AccountPreferences() {
  const { accounts, update, useLast } = useChoices();
  return (
    <>
      <label className="defaultChoice">
        Default account on this device
        <select
          value={accounts[0]}
          onChange={(e) => update({ primary: e.target.value })}
        >
          {accounts.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={useLast}
          onChange={(e) => update({ useLast: e.target.checked })}
        />
        Use last account for expenses and income separately
      </label>
    </>
  );
}
export function CategoryList({
  book,
  edit,
}: {
  book: Book;
  edit: (c: string) => void;
}) {
  const [manage, toggle] = useState(false);
  const { categories, deleted, update } = useChoices();
  function move(i: number, offset: number) {
    const order = [...categories];
    order.splice(i + offset, 0, ...order.splice(i, 1));
    update({ order: [...order, ...deleted] });
  }
  return (
    <div className="card">
      <div className="row">
        <h3>Categories</h3>
        <button className="link" onClick={() => toggle(!manage)}>
          {manage ? "Done" : "Organize"}
        </button>
      </div>
      {manage ? (
        <div className="organize">
          <small>
            Changes apply on this device. Deleting a category keeps past
            transactions and reports intact.
          </small>
          {categories.map((c, i) => (
            <div className="row" key={c}>
              <Badge book={book} category={c} />
              <span>{c}</span>
              <button
                aria-label={"Move " + c + " up"}
                disabled={!i}
                onClick={() => move(i, -1)}
              >
                <ArrowUp />
              </button>
              <button
                aria-label={"Move " + c + " down"}
                disabled={i === categories.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown />
              </button>
              <button
                className="red"
                aria-label={"Delete " + c}
                disabled={categories.length === 1}
                onClick={() => update({ removed: [...deleted, c] })}
              >
                <Trash2 />
              </button>
            </div>
          ))}
          {categories.length === 1 && (
            <small>Keep at least one category for new entries.</small>
          )}
          {!!deleted.length && (
            <>
              <h3>Deleted on this device</h3>
              {deleted.map((c) => (
                <div className="row" key={c}>
                  <span>{c}</span>
                  <button
                    className="link"
                    aria-label={"Restore " + c}
                    onClick={() =>
                      update({ removed: deleted.filter((n) => n !== c) })
                    }
                  >
                    Restore
                  </button>
                </div>
              ))}
            </>
          )}
        </div>
      ) : (
        <div className="chips categoryList">
          {categories.map((c) => (
            <button key={c} onClick={() => edit(c)}>
              <Badge book={book} category={c} />
              {c}
              <Pencil />
            </button>
          ))}
          <button onClick={() => edit("")}>+ Add category</button>
        </div>
      )}
    </div>
  );
}
