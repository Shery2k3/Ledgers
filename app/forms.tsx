import { useChoices } from "./preferences";
import { Calculator } from "./AmountCalculator";
import { kinds, type Draft } from "./quick/interpret";
import { useState, useRef, useEffect } from "react";
import { CategoryPicker } from "./categories";
import { When } from "./when";
import {
  Check,
  ChevronDown,
  ArrowLeftRight,
  Banknote,
  Calculator as CalculatorIcon,
  HandCoins,
  ArrowUpRight,
  ArrowDownLeft,
  BookOpen,
  ReceiptText,
} from "lucide-react";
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
  settleAll,
  settlementSummary,
  balance,
  offsetAmount,
  checkAllocations,
  formatMoney,
  defaultAccount,
  transfer,
  transferred,
  withdrawal,
} from "./ledger";
const primaryKinds = ["Expense", "Shared", "Income"];
const otherKinds = [
  ["Transfer", "Move money between accounts", ArrowLeftRight],
  ["Withdraw cash", "Transfer money to Cash at an ATM", Banknote],
  ["Friend paid", "Record your share of a bill they covered", ReceiptText],
  ["Lent", "Give someone money to pay back", ArrowUpRight],
  ["Borrowed", "Receive money you’ll pay back", ArrowDownLeft],
  ["Opening debt", "They already owe you money", HandCoins],
  ["I owe", "You already owe them money", BookOpen],
] as const;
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
        {!value && (
          <option value="" disabled>
            Choose account
          </option>
        )}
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
          aria-pressed={value === x}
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
  repeat,
  setupAccount,
  initialKind = "Expense",
  draft,
}: Props & {
  friend?: string;
  old?: Entry;
  repeat?: Entry;
  setupAccount?: () => void;
  initialKind?: string;
  draft?: Draft;
}) {
  const { accounts, categories, money, useLast } = useChoices();
  const source = old || repeat;
  const originalCategory =
    repeat && !categories.includes(repeat.category) ? "" : source?.category;
  const [calculating, setCalculating] = useState(false);
  const [atm, setAtm] = useState(false);
  const [fee, setFee] = useState(
    source?.kind === "Transfer" && source.spend
      ? String(source.spend / 100)
      : "",
  );
  const selectedAccounts = useRef(new Map<string, string>());
  const [more, showMore] = useState(false);
  const [error, setError] = useState("");
  const amountInput = useRef<HTMLInputElement>(null);
  const expenseCategory = useRef(
    source?.kind === "Expense"
      ? originalCategory || ""
      : draft?.category || categories[0],
  );
  const incomeCategory = useRef(
    source?.kind === "Income"
      ? originalCategory || ""
      : categories.includes("Salary")
        ? "Salary"
        : categories[0],
  );
  useEffect(() => {
    if (!draft && window.matchMedia("(pointer:fine)").matches)
      amountInput.current?.focus();
    if (repeat && window.matchMedia("(pointer:fine)").matches)
      amountInput.current?.select();
  }, []);
  const [kind, K] = useState<string>(
      source?.kind || (draft ? kinds[draft.intent] : initialKind),
    ),
    [title, T] = useState(source?.title || draft?.title || ""),
    [date, D] = useState(old?.date || draft?.date || stamp()),
    [category, C] = useState(
      originalCategory ?? draft?.category ?? categories[0],
    ),
    [account, A] = useState(
      () =>
        source?.account ||
        draft?.account ||
        defaultAccount(b, accounts, kind, useLast),
    ),
    [to, B] = useState(
      source?.to ||
        draft?.to ||
        accounts.find((a) => a !== account) ||
        accounts[0],
    );
  const [amount, M] = useState(
      source
        ? String(
            (source.kind === "Transfer"
              ? transferred(source)
              : Math.abs(
                  source.cash || source.spend || Object.values(source.debts)[0],
                )) / 100,
          )
        : draft?.amount || "",
    ),
    [people, P] = useState(b.people),
    [newName, N] = useState(""),
    [temp, H] = useState(false),
    [person, F] = useState(
      friend ||
        draft?.people[0] ||
        Object.keys(old?.debts || {})[0] ||
        Object.keys(people)[0] ||
        "",
    );
  const [who, W] = useState(
      old?.kind === "Shared"
        ? [...(old.spend ? ["Me"] : []), ...Object.keys(old.debts)]
        : ["Me", ...(draft?.people || [])],
    ),
    [mode, S] = useState(
      old?.kind === "Shared"
        ? "Custom"
        : draft && !draft.each
          ? "Equal"
          : "Per person",
    ),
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
      setError("");
      fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  function choose(next: string) {
    const withdrawing = next === "Withdraw cash";
    if (withdrawing) next = "Transfer";
    setCalculating(false);
    selectedAccounts.current.set(kind, account);
    if (withdrawing) {
      const defaults = withdrawal(accounts);
      A(defaults.account);
      B(defaults.to);
      T("ATM withdrawal");
    } else {
      A(
        selectedAccounts.current.get(next) ??
          defaultAccount(b, accounts, next, useLast),
      );
      if (atm && title === "ATM withdrawal") T("");
    }
    setAtm(withdrawing);
    if (kind === "Income") incomeCategory.current = category;
    else if (expense || shared) expenseCategory.current = category;
    C(next === "Income" ? incomeCategory.current : expenseCategory.current);
    K(next);
    setError("");
    showMore(false);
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
  const previewTotal = sum(Object.values(preview));
  const shareMoney = (n: number) => (n % 100 ? formatMoney(n, true) : money(n));
  function submit() {
    if (calculating) return;
    if ((shared || expense || kind === "Income") && !category)
      throw Error("Choose a visible category.");
    if (!opening && kind !== "Friend paid" && !accounts.includes(account))
      throw Error("Choose an account.");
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
      if (!accounts.includes(to)) throw Error("Choose a destination account.");
      if (old) e.category = old.category;
      e = transfer(e, to, n, fee, categories);
    } else {
      e.debts = {
        [person]: kind === "Lent" || kind === "Opening debt" ? n : -n,
      };
      if (opening) e.account = "";
      else e.cash = -e.debts[person];
    }
    if (old) checkAllocations(b, e);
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
      className="transaction"
      onChange={() => setError("")}
      onSubmit={(e) => {
        e.preventDefault();
        guard(submit);
      }}
    >
      {!old ? (
        <div>
          <div className="kindBar">
            {primaryKinds.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k && !more}
                onClick={() => choose(k)}
              >
                {k}
              </button>
            ))}
            <button
              type="button"
              aria-expanded={more}
              className={more || !primaryKinds.includes(kind) ? "active" : ""}
              onClick={() => showMore(!more)}
            >
              More <ChevronDown />
            </button>
          </div>
          {more ? (
            <div className="moreKinds">
              {otherKinds.map(([k, hint, Icon]) => (
                <button
                  key={k}
                  type="button"
                  className="line"
                  onClick={() => choose(k)}
                >
                  <i className="mint">
                    <Icon />
                  </i>
                  <div>
                    {k}
                    <small>{hint}</small>
                  </div>
                  {(atm ? "Withdraw cash" : kind) === k && <Check />}
                </button>
              ))}
            </div>
          ) : (
            !primaryKinds.includes(kind) && (
              <button
                type="button"
                className="link"
                onClick={() => showMore(true)}
              >
                {atm ? "Withdraw cash" : kind} <ChevronDown />
              </button>
            )
          )}
        </div>
      ) : (
        <small>{kind}</small>
      )}
      {opening && (
        <small>
          {kind === "I owe" ? "I owe them" : "They owe me"} · Existing balance
          only. No cash or spending change.
        </small>
      )}
      {draft && direct && !opening && person && (
        <small className="quickDirection">
          {kind === "Lent" ? person + " owes you" : "You owe " + person}
        </small>
      )}
      {shared && (
        <div className="splitMode">
          <Choice
            items={["Per person", "Equal", "Custom"]}
            value={mode}
            set={S}
          />
        </div>
      )}
      {calculating && (
        <Calculator
          initial={amount}
          cancel={() => setCalculating(false)}
          apply={(value) => {
            M(value);
            setCalculating(false);
            setError("");
          }}
        />
      )}
      {!calculating && (!shared || mode !== "Custom") && (
        <div className="amountTools">
          <label className="amountField">
            {shared
              ? mode === "Equal"
                ? "Bill total"
                : "Amount per person"
              : "Amount (PKR)"}
            <span>
              <b aria-hidden>Rs</b>
              <input
                ref={amountInput}
                required
                autoComplete="off"
                placeholder="0.00"
                inputMode="decimal"
                value={amount}
                onChange={(e) => M(e.target.value)}
              />
            </span>
          </label>
          <button
            type="button"
            aria-label="Calculator"
            onClick={() => setCalculating(true)}
          >
            <CalculatorIcon />
          </button>
        </div>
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
                aria-pressed={who.includes(p)}
                onClick={() =>
                  W(who.includes(p) ? who.filter((x) => x !== p) : [...who, p])
                }
              >
                {who.includes(p) && <Check />}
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
              aria-label="New person"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  guard(addPerson);
                }
              }}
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
              <span>{shareMoney(n)}</span>
            </div>
          ))}
          <hr />
          Total paid {shareMoney(previewTotal)} · Owed{" "}
          {shareMoney(previewTotal - (preview.Me || 0))}
        </aside>
      )}
      <div className="row paymentFields">
        {(shared || expense || kind === "Income") && (
          <CategoryPicker
            categories={categories}
            book={b}
            value={category}
            set={C}
          />
        )}
        {!opening && kind !== "Friend paid" && (
          <Select
            label={kind === "Transfer" ? "From" : "Account"}
            items={accounts}
            value={account}
            set={A}
          />
        )}
        {kind === "Transfer" && (
          <Select label="To" value={to} items={accounts} set={B} />
        )}
      </div>
      {kind === "Transfer" &&
        (accounts.length < 2 ? (
          <aside className="stack">
            Transfers need a second account.
            {setupAccount && (
              <button type="button" onClick={setupAccount}>
                Add account
              </button>
            )}
          </aside>
        ) : (
          <>
            <Amount
              label="Transfer fee (optional)"
              value={fee}
              set={setFee}
              required={false}
            />
            <TransferSummary
              amount={amount}
              fee={fee}
              account={account}
              to={to}
            />
          </>
        ))}
      <label>
        Description
        <input
          placeholder="Optional"
          value={title}
          onChange={(e) => T(e.target.value)}
        />
      </label>
      <When value={date} change={D} />
      <footer className="saveBar">
        {error && (
          <small className="red" role="alert">
            {error}
          </small>
        )}
        <button
          className="primary"
          disabled={calculating || (kind === "Transfer" && accounts.length < 2)}
        >
          <Check />
          Save transaction
        </button>
      </footer>
    </form>
  );
}
function TransferSummary({
  amount,
  fee,
  account,
  to,
}: Record<"amount" | "fee" | "account" | "to", string>) {
  if (!account || !to || account === to || !fee.trim()) return null;
  try {
    const n = parse(amount),
      charge = parse(fee);
    return (
      <small>
        {account} pays {formatMoney(n + charge, true)} · {to} receives{" "}
        {formatMoney(n, true)}
      </small>
    );
  } catch {
    return null;
  }
}
export function SettleAll({
  b,
  save,
  p,
  hidden,
}: Props & { p: string; hidden: boolean }) {
  const { accounts, money } = useChoices();
  const [account, setAccount] = useState(accounts[0]);
  const [date, setDate] = useState(() => stamp());
  const [error, setError] = useState("");
  const { open, offset, net } = settlementSummary(b, p);
  const before = balance(b, account);
  const exact = (n: number) => (n % 100 ? formatMoney(n, true) : money(n));
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        try {
          save(settleAll(b, p, account, date));
        } catch (e) {
          setError(String(e));
        }
      }}
    >
      <div>
        <h3>{p}</h3>
        <small>
          {open.length} outstanding {open.length === 1 ? "item" : "items"} ·
          Debt after settlement {exact(0)}
        </small>
      </div>
      {offset > 0 && (
        <div className="row">
          Cancel from each side <strong>{exact(offset)}</strong>
        </div>
      )}
      {net ? (
        <>
          <div className="row">
            {net > 0 ? "You receive" : "You pay"}{" "}
            <strong>{exact(Math.abs(net))}</strong>
          </div>
          <Select
            label="Account"
            value={account}
            set={setAccount}
            items={accounts}
          />
          <small>
            {!hidden && (
              <>
                {account} balance {exact(before)} → {exact(before + net)}.{" "}
              </>
            )}
            Net position stays the same.
          </small>
        </>
      ) : (
        <small>No payment needed. Account balances stay the same.</small>
      )}
      <When value={date} change={setDate} />
      {error && (
        <small role="alert" className="red">
          {error}
        </small>
      )}
      <button className="primary" disabled={!open.length}>
        Confirm settlement
      </button>
    </form>
  );
}

export function Payment({
  b,
  save,
  p,
  id,
  dir,
  old,
  draft,
}: Props & { p: string; id: string; dir: number; old?: Entry; draft?: Draft }) {
  const { accounts, money } = useChoices();
  const base = old
    ? { ...b, entries: b.entries.filter((e) => e.id !== old.id) }
    : b;
  // An edited payment cannot settle credit created by its own descendants.
  const later = old
    ? new Set(b.entries.slice(b.entries.indexOf(old)).map((e) => e.id))
    : null;
  const rows = dues(base, p).filter(
    ({ e, left }) =>
      (!dir || left * dir > 0) && !(e.payments && later?.has(e.id)),
  );
  const [ids, I] = useState(
      old ? Object.keys(old.payments!) : id ? [id] : rows.map((d) => d.e.id),
    ),
    [account, A] = useState(old?.account || draft?.account || accounts[0]);
  const [date, setDate] = useState(old?.date || draft?.date || stamp());
  const [error, setError] = useState("");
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
  const original = old ? Math.abs(old.cash) || offsetAmount(old) : max(ids);
  const [value, V] = useState(draft?.amount || String(original / 100));
  let rest = 0;
  try {
    rest = parse(value);
  } catch {
    /* Validate incomplete input on submit. */
  }
  const selected = max(ids);
  const extra = dir && selected ? Math.max(0, rest - selected) : 0;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        try {
          const payment = settle(
            base,
            p,
            parse(value) * (dir || 1),
            account,
            ids,
            !dir,
          );
          payment.date = date;
          if (old) {
            payment.id = old.id;
            payment.title = old.title;
            checkAllocations(base, payment);
          }
          save({
            ...b,
            entries: old
              ? b.entries.map((e) => (e.id === old.id ? payment : e))
              : [...b.entries, payment],
          });
        } catch (e) {
          setError(String(e));
        }
      }}
    >
      <h3>
        {p} · {dir === 1 ? "Paid you" : dir ? "You paid" : "Offset both ways"}
      </h3>
      <Amount value={value} set={V} />
      {!!dir && (
        <Select label="Account" value={account} set={A} items={accounts} />
      )}
      <div aria-live="polite">
        {extra > 0 ? (
          <aside className="paymentPreview">
            <strong>
              {dir > 0 ? "You’ll owe" : "They’ll owe you"}{" "}
              {extra % 100 ? formatMoney(extra, true) : money(extra)} extra
            </strong>
            <small>
              {money(selected)} settles the selected debts. The full payment{" "}
              {dir > 0 ? "goes into" : "comes out of"} {account}.
            </small>
          </aside>
        ) : (
          <small>Selected {money(selected)} · Oldest first</small>
        )}
      </div>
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
            {e.overpayment ? "Overpayment" : e.title} · {money(left)}{" "}
            {dir && applied > 0 ? " → " + money(applied) : ""}
          </label>
        );
      })}
      <When value={date} change={setDate} />
      {error && (
        <small role="alert" className="red">
          {error}
        </small>
      )}
      <button className="primary">
        {old ? "Save changes" : dir ? "Record payment" : "Offset debts"}
      </button>
    </form>
  );
}
