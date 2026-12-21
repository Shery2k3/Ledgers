import { useChoices } from "./preferences";
import { useState } from "react";
import { Check } from "lucide-react";
import { Entry, correctImport, signedImport } from "./ledger";
import { Amount, Choice, Select, Props } from "./forms";
import { CategoryPicker } from "./categories";
import { When } from "./when";
export function Correction({ b, old, save }: Props & { old: Entry }) {
  const { accounts, categories, money } = useChoices();
  const original = signedImport(old);
  const [amount, setAmount] = useState(String(Math.abs(original) / 100));
  const [type, setType] = useState(original > 0 ? "Income" : "Expense");
  const [account, setAccount] = useState(old.account);
  const [historyAccount, setHistoryAccount] = useState(
    old.historyAccount ?? old.source![4].trim(),
  );
  const [date, setDate] = useState(old.date);
  const [title, setTitle] = useState(old.title);
  const [category, setCategory] = useState(old.category);
  const [archive, setArchive] = useState(!!old.archive);
  let edited: Entry | undefined,
    problem = "";
  try {
    edited = correctImport(old, {
      amount,
      income: type === "Income",
      account,
      historyAccount,
      date,
      title,
      category,
      archive,
    });
  } catch (e) {
    problem = String(e);
  }
  return (
    <form
      className="transaction"
      onSubmit={(event) => {
        event.preventDefault();
        if (edited)
          save({
            ...b,
            entries: b.entries.map((e) => (e.id === old.id ? edited! : e)),
          });
      }}
    >
      <Choice value={type} set={setType} items={["Expense", "Income"]} />
      <Amount label="Amount (PKR)" value={amount} set={setAmount} />
      <div className="row paymentFields">
        <CategoryPicker
          categories={categories}
          book={b}
          value={category}
          set={setCategory}
        />
        {!!old.cash && (
          <Select
            label="Account"
            value={account}
            items={accounts}
            set={setAccount}
          />
        )}
      </div>
      <label>
        Description
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <When value={date} change={setDate} />
      <label>
        MyMoney account
        <input
          required
          value={historyAccount}
          onChange={(e) => setHistoryAccount(e.target.value)}
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={archive}
          onChange={(e) => setArchive(e.target.checked)}
        />
        Archive as historical debt
      </label>
      <small>
        {archive
          ? "Excluded from personal reports. Current debts stay unchanged."
          : "Opening balances and adjustments stay outside personal reports."}
      </small>
      <footer className="saveBar">
        {edited ? (
          <small>
            {old.cash
              ? "Available balance change · " + money(edited.cash - old.cash)
              : "History only · no change to available balance"}
          </small>
        ) : (
          <small role="alert" className="red">
            {problem}
          </small>
        )}
        <button disabled={!edited} className="primary">
          <Check />
          Save changes
        </button>
      </footer>
    </form>
  );
}
