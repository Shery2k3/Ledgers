import { useState } from "react";
import {
  balance,
  Row,
  convert,
  readCSV,
  unique,
  entry,
  name,
  parse,
  sum,
} from "./ledger";
import { Amount, Props, money } from "./forms";
export function Importer({ b, save }: Props) {
  const [rows, R] = useState<Row[]>([]),
    [mapping, M] = useState<Record<string, string>>({}),
    [wallets, W] = useState<Record<string, string>>({}),
    [friends, F] = useState([
      { p: "", n: "" },
      { p: "", n: "" },
    ]),
    [only, O] = useState(false),
    [edit, E] = useState(-1),
    [error, X] = useState("");
  const accounts = unique(
    rows.map((r) => r.fields[4]?.trim()).filter(Boolean),
  ).filter((k) => !(k in Object.prototype));
  const archive = (k: string) =>
    (mapping[k] || (/^Debt\s/i.test(k) ? "Archive" : "Personal")) === "Archive";
  const preview = rows.map(({ fields, skip, issue, confirmed }, i) => {
    try {
      if (issue && !confirmed) throw Error(issue);
      return {
        i,
        item: convert(fields, archive(fields[4]?.trim())),
        skip,
        error: "",
      };
    } catch (e) {
      return { i, skip, item: null, error: String(e) };
    }
  });
  const valid = preview.flatMap((r) => (!r.skip && r.item ? [r.item] : []));
  const issues = preview.filter((r) => !r.skip && r.error).length;
  const active = unique([
    ...Object.keys(b.accounts),
    ...valid.map((e) => e.account).filter(Boolean),
  ]);
  function update(i: number, x: Partial<Row>) {
    R(rows.map((r, j) => (i === j ? { ...r, ...x } : r)));
  }
  function commit() {
    try {
      if (issues || !valid.length) throw Error("Resolve flagged rows first.");
      const people = { ...b.people },
        entries: typeof b.entries = [...valid];
      for (const { p, n } of friends) {
        if (!p && !n) continue;
        const person = name(p);
        if (
          Object.keys(people).some(
            (k) => k.toLowerCase() === person.toLowerCase(),
          )
        )
          throw Error("Enter each opening balance once.");
        people[person] = true;
        entries.push({
          ...entry("Opening debt", "Opening balance"),
          debts: { [person]: parse(n) },
        });
      }
      const accounts = { ...b.accounts };
      for (const k of active)
        accounts[k] = wallets[k]?.trim()
          ? parse(wallets[k], true) -
            (Object.hasOwn(b.accounts, k) ? balance(b, k) - b.accounts[k] : 0)
          : (accounts[k] ?? 0);
      if (
        confirm(
          "Import " +
            valid.length +
            " rows and close setup? Check your current balances first.",
        )
      )
        save({
          ...b,
          people,
          accounts,
          entries: [...b.entries, ...entries],
          categories: unique([
            ...b.categories,
            ...valid.map((e) => e.category),
          ]),
          imported: true,
        });
    } catch (e) {
      X(String(e));
    }
  }
  return (
    <section className="stack">
      <small>
        Choose your final MyMoney export. Previewing stays on this device and
        changes nothing.
      </small>
      <input
        type="file"
        accept=".csv,text/csv"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          R([]);
          X("");
          M({});
          E(-1);
          O(false);
          try {
            const data = readCSV(await file.text());
            R(data);
            const names = unique(
              data
                .map((r) => r.fields[4]?.trim())
                .filter((x) => /^Debt\s/i.test(x)),
            ).slice(0, 2);
            F(
              [0, 1].map((i) => ({
                p: names[i]?.replace(/^Debt\s+/i, "") || "",
                n: "",
              })),
            );
          } catch (e) {
            X(String(e));
          }
        }}
      />
      {!!rows.length && (
        <>
          <h3>Map accounts</h3>
          <small>
            Personal rows count toward historical spending or income. Archive
            keeps old advances and repayments out of live totals. Neither
            changes cash balances.
          </small>
          {accounts.map((a) => (
            <label key={a} className="row">
              {a}
              <select
                value={archive(a) ? "Archive" : "Personal"}
                onChange={(e) => M({ ...mapping, [a]: e.target.value })}
              >
                <option>Personal</option>
                <option>Archive</option>
              </select>
            </label>
          ))}
          <h3>
            {valid.length} ready · {issues} flagged ·{" "}
            {rows.filter((r) => r.skip).length} skipped
          </h3>
          <small>
            Spending {money(sum(valid.map((e) => e.spend)))} · Income{" "}
            {money(sum(valid.map((e) => e.income)))} · Archived{" "}
            {valid.filter((e) => e.archive).length}
          </small>
          <label className="check">
            <input type="checkbox" checked={only} onChange={() => O(!only)} />
            Show exceptions only
          </label>
          <div className="preview">
            {preview.map(({ i, skip, error }) => {
              const r = rows[i];
              if (only && !error && edit !== i) return null;
              return (
                <article key={i}>
                  <div className="row">
                    <button onClick={() => E(edit === i ? -1 : i)}>
                      #{i + 1} {edit === i ? "Close" : "Edit"}
                    </button>
                    <small className="red">{skip ? "Skipped" : error}</small>
                    <button onClick={() => update(i, { skip: !skip })}>
                      {skip ? "Include" : "Skip"}
                    </button>
                  </div>
                  <small>{r.fields.join(" · ")}</small>
                  {edit === i && (
                    <>
                      {[
                        "Time",
                        "Type",
                        "Amount",
                        "Category",
                        "Account",
                        "Notes",
                      ].map((l, j) => (
                        <label key={l}>
                          {l}
                          <input
                            value={r.fields[j] || ""}
                            onChange={(e) => {
                              const fields = [...r.fields];
                              fields[j] = e.target.value;
                              update(i, { fields });
                            }}
                          />
                        </label>
                      ))}
                      {r.issue && (
                        <button
                          onClick={() =>
                            update(i, {
                              fields: Array.from(
                                { length: 6 },
                                (_, j) => r.fields[j] || "",
                              ),
                              confirmed: true,
                            })
                          }
                        >
                          Accept these six fields
                        </button>
                      )}
                    </>
                  )}
                </article>
              );
            })}
          </div>
          <h3>Current balances</h3>
          <small>
            Enter what you have today. Blank preserves the existing balance or
            starts a new account at zero.
          </small>
          {active.map((k) => (
            <Amount
              key={k}
              label={k}
              value={wallets[k] || ""}
              set={(s) => W({ ...wallets, [k]: s })}
            />
          ))}
          <h3>Who owes you today?</h3>
          <small>
            Use the actual outstanding amount. Clear both fields to omit a
            person. You can also add opening debts later.
          </small>
          {friends.map(({ p, n }, i) => (
            <div className="row" key={i}>
              <label>
                Name
                <input
                  value={p}
                  onChange={(e) =>
                    F(
                      friends.map((f, j) =>
                        j === i ? { ...f, p: e.target.value } : f,
                      ),
                    )
                  }
                />
              </label>
              <Amount
                value={n}
                set={(n) =>
                  F(friends.map((f, j) => (j === i ? { ...f, n } : f)))
                }
              />
            </div>
          ))}
          <button
            disabled={!!issues || !valid.length}
            className="primary"
            onClick={commit}
          >
            Import {valid.length} rows
          </button>
        </>
      )}
      {error && <strong className="red">{error}</strong>}
    </section>
  );
}
