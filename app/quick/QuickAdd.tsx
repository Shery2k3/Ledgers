import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Cloud,
  Keyboard,
  Zap,
} from "lucide-react";
import { Add, Payment, type Props } from "../forms";
import { useChoices } from "../preferences";
import { request } from "../vault";
import { name as personName, stamp } from "../ledger";
import { historyFor, suggestions, normalize } from "./language";
import { interpret, kinds, maskText, type Draft, type Hint } from "./interpret";
import { validateHint } from "./provider";

export function QuickAdd({
  b,
  save,
  owner,
  manual,
}: Props & { owner?: string; manual: () => void }) {
  const { accounts, categories, useLast } = useChoices();
  const [text, setText] = useState(""),
    [review, setReview] = useState<Draft>(),
    [hint, setHint] = useState<Hint>(),
    [online, setOnline] = useState(false);
  const [error, warn] = useState(""),
    [loading, wait] = useState(false);
  const [selected, select] = useState(-1),
    [dismiss, hide] = useState(false);
  const [added, setAdded] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null),
    generation = useRef(0);
  const history = useMemo(() => historyFor(b), [b]);
  const book = useMemo(
    () =>
      added.length
        ? {
            ...b,
            people: {
              ...b.people,
              ...Object.fromEntries(added.map((p) => [p, true])),
            },
          }
        : b,
    [b, added],
  );
  const choices = useMemo(
    () => (dismiss ? [] : suggestions(text, book)),
    [dismiss, text, book],
  );
  const result = useMemo(
    () =>
      interpret(
        text,
        book,
        accounts,
        categories,
        history,
        stamp(),
        hint,
        useLast,
      ),
    [text, book, accounts, categories, history, hint, useLast],
  );
  const masked = maskText(text, b);
  useEffect(() => {
    if (!review) input.current?.focus();
    return () => {
      generation.current++;
    };
  }, [review]);
  function change(value: string, keepPeople = false) {
    generation.current++;
    setText(value);
    setHint(undefined);
    wait(false);
    warn("");
    hide(false);
    select(-1);
    setOnline(false);
    if (!keepPeople) setAdded([]);
  }
  function pick(value: string, keepPeople = false) {
    change(value, keepPeople);
    input.current?.focus();
  }
  async function assist() {
    const id = ++generation.current;
    wait(true);
    warn("");
    try {
      const response = await request("interpret", {
        expected: owner,
        text: masked,
      });
      if (generation.current !== id) return;
      const suggestion = validateHint(response.hint);
      if (!suggestion) throw Error("Try another phrase or use Manual.");
      setHint(suggestion);
      setOnline(true);
    } catch (e) {
      if (generation.current === id)
        warn(e instanceof Error ? e.message : "Online help unavailable.");
    } finally {
      if (generation.current === id) wait(false);
    }
  }
  if (review)
    return (
      <>
        <div className="quickBack">
          <button
            type="button"
            onClick={() => {
              setReview(undefined);
              hide(true);
              select(-1);
            }}
          >
            <ArrowLeft />
            Edit text
          </button>
          <small>
            {online
              ? "Online suggestion"
              : review.learned
                ? "From past entries"
                : "Review entry"}
          </small>
        </div>
        {review.intent === "repayment_in" ||
        review.intent === "repayment_out" ? (
          <Payment
            b={book}
            save={save}
            draft={review}
            p={review.people[0]}
            dir={review.intent === "repayment_in" ? 1 : -1}
            id=""
          />
        ) : (
          <Add b={book} save={save} draft={review} />
        )}
      </>
    );
  const ready = !("error" in result);
  const candidate =
    ((!ready && result.missing) || undefined) ??
    text.match(
      /(?:^|\s)(?:loaned|lent|lend|borrowed\s+(?:[\d.,k]+\s+)?from)\s+([a-zA-Z]{1,30})\b/i,
    )?.[1] ??
    text.match(/(?:^|\s)([a-zA-Z]{1,30})\s+(?:ko|ne|se)\s/i)?.[1];
  const typedName = candidate
    ? (text.match(new RegExp("\\b" + candidate + "\\b", "i"))?.[0] ?? candidate)
    : undefined;
  const fresh = typedName && typedName[0].toUpperCase() + typedName.slice(1);
  const closeName = fresh
    ? suggestions(fresh, b).find(
        (m) => m.type === "Person" && normalize(m.label) !== normalize(fresh),
      )
    : undefined;
  const canAdd =
    fresh &&
    /^[a-zA-Z]{1,30}$/.test(fresh) &&
    !Object.keys({ ...book.people, ...b.accounts }).some(
      (s) => normalize(s) === normalize(fresh),
    ) &&
    !/^(someone|me|i|you|from|him|her|them|my|to|us|main|mujh|apne)$/i.test(
      fresh,
    );
  const details = ready
    ? [
        kinds[result.intent],
        result.people.join(", ") ||
          (result.intent === "transfer" ? "" : result.category),
        result.intent === "friend_paid" ? "" : result.account,
        result.to && "→ " + result.to,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  function proceed() {
    if (ready) {
      const latest = interpret(
        text,
        book,
        accounts,
        categories,
        history,
        stamp(),
        hint,
      );
      if (!("error" in latest)) setReview(latest);
    }
  }
  return (
    <div className="quickPanel">
      <label htmlFor="quickText">What happened?</label>
      <div className="quickField">
        <Zap />
        <input
          id="quickText"
          ref={input}
          maxLength={240}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          role="combobox"
          aria-expanded={!!choices.length}
          aria-controls={choices.length ? "quickOptions" : undefined}
          aria-autocomplete="list"
          aria-activedescendant={
            selected >= 0 ? "option" + selected : undefined
          }
          value={text}
          placeholder="KFC burger 500"
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape" && choices.length) {
              e.preventDefault();
              hide(true);
              select(-1);
            }
            if (choices.length && ["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              select(
                (selected +
                  (e.key === "ArrowDown" ? 1 : selected < 0 ? 0 : -1) +
                  choices.length) %
                  choices.length,
              );
            }
            if (e.key === "Enter") {
              e.preventDefault();
              if (choices[selected]) pick(choices[selected].value);
              else proceed();
            }
          }}
        />
      </div>
      {!!choices.length && (
        <div id="quickOptions" role="listbox" aria-label="Suggestions">
          {choices.map(({ value, label, type }, i) => (
            <button
              key={label}
              id={"option" + i}
              role="option"
              tabIndex={-1}
              aria-selected={selected === i}
              onClick={() => pick(value)}
            >
              {label}
              <small>{type}</small>
            </button>
          ))}
        </div>
      )}
      {!text.trim() ? (
        <div className="quickExamples">
          <small>Try English or Roman Urdu</small>
          {[
            "Had KFC burger 500",
            "Petrol dalwaya 3k",
            "X ko 1000 udhar diye",
          ].map((s) => (
            <button key={s} onClick={() => pick(s)}>
              {s}
              <ChevronRight />
            </button>
          ))}
        </div>
      ) : (
        <div className="quickResult" aria-live="polite">
          {ready ? (
            <>
              <small>
                {online
                  ? "Online suggestion"
                  : result.learned
                    ? "From past entries"
                    : "On device"}
              </small>
              <strong>
                Rs{" "}
                {Number(result.amount).toLocaleString("en-PK", {
                  maximumFractionDigits: 2,
                })}
                {result.intent === "shared" && result.each ? " each" : ""}
              </strong>
              <div>{details}</div>
              <small>
                {new Date(result.date + "Z").toLocaleString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                  hour12: true,
                  timeZone: "UTC",
                })}
              </small>
              {result.intent === "shared" && (
                <small>
                  You paid · {result.people.length + 1} people including you ·{" "}
                  {result.each ? "Per person" : "Split equally"}
                </small>
              )}
              {result.overpayment > 0 && (
                <small>
                  Rs {result.overpayment / 100} over the balance. Review the
                  extra amount before recording payment.
                </small>
              )}
              {added.length > 0 && (
                <small>{added.join(", ")} will be added on save.</small>
              )}
              <button className="primary" onClick={proceed}>
                {result.overpayment
                  ? "Review overpayment"
                  : "Review transaction"}
                <ArrowRight />
              </button>
            </>
          ) : (
            <>
              <div>{result.error}</div>
              {result.times && (
                <div className="chips">
                  {result.times.map((t) => (
                    <button key={t.label} onClick={() => pick(t.value, true)}>
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
              {result.error.startsWith("Use the exact name") &&
                canAdd &&
                closeName && (
                  <button
                    onClick={() =>
                      pick(
                        text.replace(
                          new RegExp("\\b" + candidate + "\\b", "i"),
                          () => closeName.label,
                        ),
                        true,
                      )
                    }
                  >
                    Did you mean {closeName.label}?
                  </button>
                )}
              {result.error.startsWith("Use the exact name") && canAdd && (
                <button
                  onClick={() => {
                    try {
                      setAdded([...added, personName(fresh)]);
                      warn("");
                    } catch {
                      warn("Choose another name.");
                    }
                  }}
                >
                  Add {fresh} to this draft
                </button>
              )}
              {result.choose && !hint && (
                <div className="chips">
                  {(["expense", "income", "lent", "borrowed"] as const).map(
                    (intent) => (
                      <button
                        key={intent}
                        onClick={() => {
                          generation.current++;
                          wait(false);
                          setHint({ intent, category: "Other" });
                          warn("");
                        }}
                      >
                        {kinds[intent]}
                      </button>
                    ),
                  )}
                </div>
              )}
              {result.online && owner && !hint && (
                <details>
                  <summary>
                    <Cloud />
                    Try online help
                  </summary>
                  <small>
                    Send this text to Cloudflare for a suggestion. Check for
                    personal details before sending.
                  </small>
                  <p>{masked}</p>
                  <button disabled={loading} onClick={assist}>
                    {loading ? "Checking…" : "Send for suggestion"}
                  </button>
                </details>
              )}
              {hint && (
                <small>Try adding a clearer description or use Manual.</small>
              )}
              {error && <small role="alert">{error}</small>}
            </>
          )}
        </div>
      )}
      <div className="quickFoot">
        <small>
          <Check />
          Review before saving
        </small>
        <button onClick={manual}>
          <Keyboard />
          Manual
        </button>
      </div>
    </div>
  );
}
