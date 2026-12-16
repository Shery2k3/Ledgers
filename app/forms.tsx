import { useState } from "react";
import {
  Book,
  Entry,
  entry,
  stamp,
  name,
  parse,
  bill,
  split,
  sum,
  dues,
  settle,
  unique,
  convert,
  Row,
  readCSV,
} from "./ledger";
export const money = (n: number) =>
  (n < 0 ? "−" : "") +
  "Rs " +
  (Math.abs(n) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
export type Props = { b: Book; save: (b: Book) => void };
export function Amount({
  label = "Amount",
  value,
  set,
  required = true,
}: {
  label?: string;
  value: string;
  set: (s: string) => void;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        placeholder="0.00"
        inputMode="decimal"
        required={required}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function Select({
  label,
  value,
  set,
  items,
}: {
  label: string;
  value: string;
  set: (s: string) => void;
  items: string[];
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {items.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
}
export function Choice({
  value,
  set,
  items,
}: {
  value: string;
  set: (s: string) => void;
  items: string[];
}) {
  return (
    <div className="chips">
      {items.map((x) => (
        <button
          type="button"
          key={x}
          className={value === x ? "active" : ""}
          onClick={() => set(x)}
        >
          {x}
        </button>
      ))}
    </div>
  );
}
export function Add({
  b,
  save,
  friend = "",
  old,
  initialKind = "Expense",
}: Props & { friend?: string; old?: Entry; initialKind?: string }) {
  const accounts = Object.keys(b.accounts);
  const [kind, K] = useState(old?.kind || initialKind),
    [title, T] = useState(old?.title || ""),
    [date, D] = useState(old?.date || stamp()),
    [category, C] = useState(old?.category || b.categories[0]),
    [account, A] = useState(old?.account || accounts[0]),
    [to, B] = useState(old?.to || accounts[1] || accounts[0]);
  const [amount, M] = useState(
      old
        ? String(
            Math.abs(old.cash || old.spend || Object.values(old.debts)[0]) /
              100,
          )
        : "",
    ),
    [people, P] = useState(b.people),
    [newName, N] = useState(""),
    [temp, H] = useState(false),
    [person, F] = useState(
      friend ||
        Object.keys(old?.debts || {})[0] ||
        Object.keys(people)[0] ||
        "",
    );
  const [who, W] = useState(
      old?.kind === "Shared"
        ? [...(old.spend ? ["Me"] : []), ...Object.keys(old.debts)]
        : ["Me"],
    ),
    [mode, S] = useState(old?.kind === "Shared" ? "Custom" : "Per person"),
    [custom, U] = useState<Record<string, string>>(
      old
        ? Object.fromEntries(
            Object.entries({ ...old.debts, Me: old.spend }).map(([p, n]) => [
              p,
              String(n / 100),
            ]),
          )
        : {},
    );
  const shared = kind === "Shared",
    direct = [
      "Lent",
      "Borrowed",
      "Friend paid",
      "Opening debt",
      "I owe",
    ].includes(kind),
    expense = kind === "Expense" || kind === "Friend paid",
    opening = kind === "Opening debt" || kind === "I owe";
  function guard(fn: () => void) {
    try {
      fn();
    } catch (e) {
      alert(String(e));
    }
  }
  function addPerson() {
    const p = name(newName);
    if (Object.keys(people).some((k) => k.toLowerCase() === p.toLowerCase()))
      throw Error("That person already exists.");
    P({ ...people, [p]: !temp });
    F(p);
    W([...who, p]);
    N("");
  }
  function shares() {
    return split(mode === "Custom" ? 0 : parse(amount), who, mode, custom);
  }
  let preview: Record<string, number> = {};
  if (shared)
    try {
      preview = shares();
    } catch {}
  function submit() {
    if ((shared || direct) && newName.trim())
      throw Error("Add the person or clear their name before saving.");
    let e = entry(
      kind,
      title.trim() ||
        (shared || expense || kind === "Income" ? category : kind),
      date,
    );
    if (old) e.id = old.id;
    e.account = account;
    if (shared || expense || kind === "Income") e.category = category;
    if (direct && !person) throw Error("Add a person first.");
    const n = shared ? 0 : parse(amount);
    if (shared) {
      if (!who.some((p) => p !== "Me"))
        throw Error("Select someone to share with.");
      e = bill(e, shares(), "Me");
    } else if (expense)
      e = bill(e, { Me: n }, kind === "Friend paid" ? person : "Me");
    else if (kind === "Income") {
      e.cash = n;
      e.income = n;
    } else if (kind === "Transfer") {
      if (account === to) throw Error("Select different accounts.");
      e.to = to;
      e.cash = -n;
    } else {
      e.debts = {
        [person]: kind === "Lent" || kind === "Opening debt" ? n : -n,
      };
      if (opening) e.account = "";
      else e.cash = -e.debts[person];
    }
    save({
      ...b,
      people,
      entries: old
        ? b.entries.map((x) => (x.id === old.id ? e : x))
        : [...b.entries, e],
    });
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        guard(submit);
      }}
    >
      {!old && (
        <Choice
          value={kind}
          set={(k) => {
            K(k);
            if (!title)
              C(
                k === "Income" && b.categories.includes("Salary")
                  ? "Salary"
                  : b.categories[0],
              );
          }}
          items={[
            "Expense",
            "Shared",
            "Income",
            "Transfer",
            "Friend paid",
            "Lent",
            "Borrowed",
            "Opening debt",
            "I owe",
          ]}
        />
      )}
      {opening && (
        <small>
          {kind === "I owe" ? "I owe them" : "They owe me"} · Existing balance
          only. No cash or spending change.
        </small>
      )}
      {shared && (
        <Choice
          items={["Per person", "Equal", "Custom"]}
          value={mode}
          set={S}
        />
      )}
      {(!shared || mode !== "Custom") && (
        <Amount
          label={
            shared
              ? mode === "Equal"
                ? "Bill total"
                : "Amount per person"
              : "Amount (PKR)"
          }
          value={amount}
          set={M}
        />
      )}
      {shared && (
        <>
          <small>You paid · Select participants</small>
          <div className="chips">
            {["Me", ...Object.keys(people)].map((p) => (
              <button
                type="button"
                key={p}
                className={who.includes(p) ? "active" : ""}
                onClick={() =>
                  W(who.includes(p) ? who.filter((x) => x !== p) : [...who, p])
                }
              >
                {p}
              </button>
            ))}
          </div>
        </>
      )}
      {direct && person && (
        <Select
          label="Person"
          items={Object.keys(people)}
          value={person}
          set={F}
        />
      )}
      {(direct || shared) && (
        <>
          <div className="row">
            <input
              placeholder="New person"
              value={newName}
              onChange={(e) => N(e.target.value)}
            />
            <button type="button" onClick={() => guard(addPerson)}>
              Add
            </button>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={temp}
              onChange={(e) => H(e.target.checked)}
            />
            One-time person
          </label>
        </>
      )}
      {shared &&
        mode === "Custom" &&
        who.map((p) => (
          <Amount
            key={p}
            label={p}
            value={custom[p] || ""}
            set={(x) => U({ ...custom, [p]: x })}
          />
        ))}
      {shared && Object.keys(preview).length > 0 && (
        <aside>
          {Object.entries(preview).map(([p, n]) => (
            <div className="row" key={p}>
              {p}
              <span>{money(n)}</span>
            </div>
          ))}
          <hr />
          Total paid {money(sum(Object.values(preview)))} · Owed{" "}
          {money(sum(Object.values(preview)) - (preview.Me || 0))}
        </aside>
      )}
      <div className="row">
        {(shared || expense || kind === "Income") && (
          <CategoryPicker book={b} value={category} set={C} />
        )}
        {!opening && kind !== "Friend paid" && (
          <Select label="Account" items={accounts} value={account} set={A} />
        )}
        {kind === "Transfer" && (
          <Select label="To" value={to} items={accounts} set={B} />
        )}
      </div>
      <label>
        Description
        <input
          placeholder="Optional"
          value={title}
          onChange={(e) => T(e.target.value)}
        />
      </label>
      <label>
        Date and time
        <input
          required
          type="datetime-local"
          value={date}
          onChange={(e) => D(e.target.value)}
        />
      </label>
      <button className="primary">Save transaction</button>
    </form>
  );
}
export function Payment({
  b,
  save,
  p,
  id,
  dir,
}: Props & { p: string; id: string; dir: number }) {
  const rows = dues(b, p).filter((d) => !dir || d.left * dir > 0);
  const [ids, I] = useState(id ? [id] : rows.map((d) => d.e.id)),
    [account, A] = useState(Object.keys(b.accounts)[0]);
  const max = (keys: string[]) =>
    Math.min(
      ...(dir ? [dir] : [1, -1]).map((sign) =>
        sum(
          rows
            .filter((d) => keys.includes(d.e.id) && d.left * sign > 0)
            .map((d) => Math.abs(d.left)),
        ),
      ),
    );
  const [value, V] = useState(String(max(ids) / 100));
  let rest = Number(value) * 100;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        try {
          save({
            ...b,
            entries: [
              ...b.entries,
              settle(b, p, parse(value) * (dir || 1), account, ids, !dir),
            ],
          });
        } catch (e) {
          alert(String(e));
        }
      }}
    >
      <h3>
        {p} · {dir === 1 ? "Paid you" : dir ? "You paid" : "Offset both ways"}
      </h3>
      <Amount value={value} set={V} />
      {!!dir && (
        <Select
          label="Account"
          value={account}
          set={A}
          items={Object.keys(b.accounts)}
        />
      )}
      <small>Selected {money(max(ids))} · Oldest first</small>
      {rows.map(({ e, left }) => {
        const checked = ids.includes(e.id);
        const applied = checked ? Math.min(rest, Math.abs(left)) : 0;
        if (dir) rest -= applied;
        return (
          <label className="check" key={e.id}>
            <input
              type="checkbox"
              checked={checked}
              onChange={() => {
                const next = checked
                  ? ids.filter((k) => k !== e.id)
                  : [...ids, e.id];
                I(next);
                V(String(max(next) / 100));
              }}
            />
            {e.title} · {money(left)}{" "}
            {dir && applied > 0 ? " → " + money(applied) : ""}
          </label>
        );
      })}
      <button className="primary">
        {dir ? "Record payment" : "Offset debts"}
      </button>
    </form>
  );
}
import { CategoryPicker } from "./categories";
