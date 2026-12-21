import { useState, useRef, useEffect, type PointerEvent } from "react";
import {
  CalendarDays,
  Clock3,
  ChevronLeft,
  ChevronRight,
  Keyboard,
  X,
  ChevronDown,
} from "lucide-react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { stamp } from "./ledger";

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (date: Date) =>
  [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
const label = (date: Date) =>
  date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export function When({
  value,
  change,
}: {
  value: string;
  change: (s: string) => void;
}) {
  const [day, time] = value.split("T");
  const [hour, minute] = time.split(":").map(Number);
  const [panel, setPanel] = useState<"date" | "time" | null>(null);
  const today = new Date(),
    yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const display =
    day === dayKey(today)
      ? "Today"
      : day === dayKey(yesterday)
        ? "Yesterday"
        : label(new Date(day + "T12:00"));
  const period = hour >= 12 ? "PM" : "AM";
  function select(date: Date) {
    change(dayKey(date) + "T" + time);
    setPanel(null);
  }
  return (
    <div className="when">
      <div className="whenLabel">Date and time</div>
      <div className="whenButtons">
        <button
          type="button"
          aria-expanded={panel === "date"}
          onClick={() => {
            setPanel(panel === "date" ? null : "date");
          }}
        >
          <CalendarDays />
          {display}
        </button>
        <button
          type="button"
          aria-expanded={panel === "time"}
          onClick={() => setPanel(panel === "time" ? null : "time")}
        >
          <Clock3 />
          {hour % 12 || 12}:{pad(minute)} {period}
        </button>
      </div>
      {panel === "date" && (
        <DatePicker
          day={day}
          today={today}
          yesterday={yesterday}
          select={select}
          close={() => setPanel(null)}
        />
      )}
      {panel === "time" && (
        <TimePicker
          hour={hour}
          minute={minute}
          close={() => setPanel(null)}
          apply={(t) => {
            change(day + "T" + t);
            setPanel(null);
          }}
        />
      )}
    </div>
  );
}

function usePickerSheet() {
  const sheet = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = sheet.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return sheet;
}

function DatePicker({
  day,
  today,
  yesterday,
  select,
  close,
}: {
  day: string;
  today: Date;
  yesterday: Date;
  select: (date: Date) => void;
  close: () => void;
}) {
  const sheet = usePickerSheet();
  const [view, show] = useState<"days" | "months" | "years">("days");
  const [cursor, go] = useState(() => new Date(day.slice(0, 7) + "-01T12:00"));
  const year = cursor.getFullYear(),
    month = cursor.getMonth();
  const [firstYear, page] = useState(year - 5);
  const offset = (cursor.getDay() + 6) % 7;
  const unit =
    view === "days" ? "month" : view === "months" ? "year" : "12 years";
  function move(delta: number) {
    if (view === "years") page(firstYear + delta * 12);
    else
      go(new Date(year, month + delta * (view === "months" ? 12 : 1), 1, 12));
  }
  function years() {
    page(year - 5);
    show("years");
  }
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".calendarGrid", {
          opacity: 0.45,
          scale: 0.985,
          duration: 0.16,
          clearProps: "transform,opacity",
        });
        gsap.from(".calendarTitle", {
          opacity: 0.65,
          y: 2,
          duration: 0.14,
          clearProps: "transform,opacity",
        });
      });
      return () => media.revert();
    },
    {
      scope: sheet,
      dependencies: [view, cursor, firstYear],
      revertOnUpdate: true,
    },
  );
  return (
    <dialog
      ref={sheet}
      className="dateSheet"
      aria-label="Select date"
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
    >
      <div className="row">
        <h3>
          {view === "days"
            ? "Select date"
            : view === "months"
              ? "Select month"
              : "Select year"}
        </h3>
        <button type="button" aria-label="Close calendar" onClick={close}>
          <X />
        </button>
      </div>
      <div className="monthNav">
        <button
          type="button"
          aria-label={"Previous " + unit}
          onClick={() => move(-1)}
        >
          <ChevronLeft />
        </button>
        <div className="calendarTitle" aria-live="polite">
          {view === "days" && (
            <button
              type="button"
              aria-label="Choose month"
              onClick={() => show("months")}
            >
              {cursor.toLocaleString("en-GB", { month: "long" })}
              <ChevronDown />
            </button>
          )}
          {view !== "years" ? (
            <button type="button" aria-label="Choose year" onClick={years}>
              {year}
              <ChevronDown />
            </button>
          ) : (
            <strong>
              {firstYear} &ndash; {firstYear + 11}
            </strong>
          )}
        </div>
        <button
          type="button"
          aria-label={"Next " + unit}
          onClick={() => move(1)}
        >
          <ChevronRight />
        </button>
      </div>
      {view === "days" ? (
        <div className="calendarGrid days">
          {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
            <span key={d}>{d}</span>
          ))}
          {Array.from({ length: 42 }, (_, i) => {
            const date = new Date(year, month, i + 1 - offset, 12);
            const key = dayKey(date);
            return (
              <button
                type="button"
                key={key}
                aria-label={label(date)}
                aria-current={key === dayKey(today) ? "date" : undefined}
                aria-pressed={key === day}
                className={date.getMonth() !== month ? "adjacent" : undefined}
                onClick={() => select(date)}
              >
                <span>{date.getDate()}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="calendarGrid calendarOptions">
          {Array.from({ length: 12 }, (_, i) =>
            view === "months" ? (
              <button
                type="button"
                key={i}
                aria-pressed={month === i}
                onClick={() => {
                  go(new Date(year, i, 1, 12));
                  show("days");
                }}
              >
                {new Date(year, i, 1).toLocaleString("en-GB", {
                  month: "short",
                })}
              </button>
            ) : (
              <button
                type="button"
                key={firstYear + i}
                aria-pressed={year === firstYear + i}
                onClick={() => {
                  go(new Date(firstYear + i, month, 1, 12));
                  show("months");
                }}
              >
                {firstYear + i}
              </button>
            ),
          )}
        </div>
      )}
      <div className="dateFooter">
        {view === "days" ? (
          [today, yesterday].map((d, i) => (
            <button type="button" key={i} onClick={() => select(d)}>
              {i ? "Yesterday" : "Today"}{" "}
              <small aria-hidden="true">
                {d.toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                })}
              </small>
            </button>
          ))
        ) : (
          <button type="button" onClick={() => show("days")}>
            <ChevronLeft />
            Back to calendar
          </button>
        )}
      </div>
    </dialog>
  );
}

function TimePicker({
  hour,
  minute,
  apply,
  close,
}: {
  hour: number;
  minute: number;
  apply: (value: string) => void;
  close: () => void;
}) {
  const sheet = usePickerSheet();
  const [manual, type] = useState(false);
  const [hours, selectHours] = useState(true);
  const [h, setH] = useState(pad(hour % 12 || 12));
  const [m, setM] = useState(pad(minute));
  const [pm, setPm] = useState(hour >= 12);
  const valid = +h >= 1 && +h <= 12 && m !== "" && +m < 60;
  const active = hours ? +h : +m;
  const steps = hours ? 12 : 60;
  const pointer = useRef<number | null>(null);
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".timeFace", {
          scale: 0.96,
          opacity: 0.5,
          duration: 0.18,
          clearProps: "transform,opacity",
        });
        gsap.from(".timeHint", {
          y: 4,
          opacity: 0,
          duration: 0.17,
          clearProps: "transform,opacity",
        });
      });
      return () => media.revert();
    },
    { scope: sheet, dependencies: [manual], revertOnUpdate: true },
  );
  function choose(n: number) {
    const v = (n + steps) % steps;
    if (hours) setH(pad(v || 12));
    else setM(pad(v));
  }
  function position(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left - box.width / 2,
      y = e.clientY - box.top - box.height / 2;
    if (Math.hypot(x, y) < box.width * 0.26) return false;
    choose(Math.round((Math.atan2(x, -y) * steps) / (2 * Math.PI)));
    return true;
  }
  const period = (
    <div className="meridiem">
      {["AM", "PM"].map((p, i) => (
        <button
          type="button"
          key={p}
          aria-pressed={pm === !!i}
          onClick={() => setPm(!!i)}
        >
          {p}
        </button>
      ))}
    </div>
  );
  return (
    <dialog
      ref={sheet}
      className="timeSheet"
      aria-label="Select time"
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
    >
      <div className="row">
        <h3>Select time</h3>
        <button
          type="button"
          className="timeMode"
          disabled={!valid}
          onClick={() => {
            setH(pad(+h));
            setM(pad(+m));
            type(!manual);
          }}
        >
          {manual ? <Clock3 /> : <Keyboard />}
          {manual ? "Dial" : "Type time"}
        </button>
      </div>
      {manual ? (
        <div className="timeFace clockInputs">
          {["Hour", "Minute"].map((name, i) => (
            <label key={name}>
              {name}
              <input
                autoFocus={!i}
                inputMode="numeric"
                autoComplete="off"
                maxLength={2}
                value={i ? m : h}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  if (/^\d{0,2}$/.test(e.target.value))
                    (i ? setM : setH)(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
              />
            </label>
          ))}
          {period}
        </div>
      ) : (
        <div className="timeFace dial">
          <div
            className="timeTrack"
            role="slider"
            tabIndex={0}
            aria-label={hours ? "Hour" : "Minute"}
            aria-valuemin={hours ? 1 : 0}
            aria-valuemax={hours ? 12 : 59}
            aria-valuenow={active}
            onKeyDown={(e) => {
              if (
                [
                  "ArrowUp",
                  "ArrowRight",
                  "ArrowDown",
                  "ArrowLeft",
                  "Home",
                  "End",
                ].includes(e.key)
              ) {
                e.preventDefault();
                choose(
                  e.key === "Home"
                    ? hours
                      ? 1
                      : 0
                    : e.key === "End"
                      ? hours
                        ? 12
                        : 59
                      : active +
                        (["ArrowUp", "ArrowRight"].includes(e.key) ? 1 : -1),
                );
              }
            }}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0 || !position(e)) return;
              pointer.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (pointer.current === e.pointerId) position(e);
            }}
            onPointerUp={(e) => {
              if (pointer.current !== e.pointerId) return;
              pointer.current = null;
              position(e);
              if (hours) selectHours(false);
            }}
            onLostPointerCapture={() => {
              pointer.current = null;
            }}
          >
            <svg viewBox="0 0 300 300" aria-hidden="true">
              <circle
                cx="150"
                cy="150"
                r="135"
                fill="#10161e"
                stroke="#576474"
                strokeWidth="1"
              />
              <circle
                cx="150"
                cy="150"
                r="131"
                fill="none"
                stroke="#303945"
                strokeWidth="5"
              />
              <circle
                cx="150"
                cy="150"
                r="126"
                fill="#171e27"
                stroke="#465260"
                strokeWidth="1"
              />
              <circle
                cx="150"
                cy="150"
                r="131"
                stroke="#88d9bb"
                strokeWidth="4"
                fill="none"
                transform="rotate(-90 150 150)"
                pathLength="60"
                strokeDasharray={((active % steps) * 60) / steps + " 60"}
                strokeLinecap="round"
              />
              {Array.from({ length: 60 }, (_, i) => (
                <path
                  key={i}
                  transform={"rotate(" + i * 6 + " 150 150)"}
                  d={i % 5 ? "M150 9v3" : "M150 6v6"}
                  stroke={i % 5 ? "#596370" : "#ced5da"}
                  strokeWidth="1.6"
                />
              ))}
              {Array.from({ length: 12 }, (_, i) => {
                const v = hours ? i || 12 : i * 5;
                return (
                  <text
                    key={i}
                    x={150 + 104 * Math.sin((i * Math.PI) / 6)}
                    y={155 - 104 * Math.cos((i * Math.PI) / 6)}
                    fill={v === active ? "#90f1c7" : "#c4cdd8"}
                    fontWeight={v === active ? 750 : 500}
                    textAnchor="middle"
                  >
                    {hours ? v : pad(v)}
                  </text>
                );
              })}
              <g transform={"rotate(" + (active * 360) / steps + " 150 150)"}>
                <circle
                  cx="150"
                  cy="19"
                  r="12"
                  fill="#0a1016"
                  stroke="#697681"
                />
                <circle
                  cx="150"
                  cy="19"
                  r="9"
                  fill="#b2bec8"
                  stroke="#f5f8fa"
                  strokeWidth="1.5"
                />
                <circle
                  cx="150"
                  cy="19"
                  r="5"
                  fill="#203633"
                  stroke="#6a7b82"
                />
                <circle cx="150" cy="19" r="3" fill="#90f1c7" />
              </g>
            </svg>
          </div>
          <div className="dialCenter">
            <div className="dialDigits">
              <button
                type="button"
                aria-label="Pick hours"
                aria-pressed={hours}
                onClick={() => selectHours(true)}
              >
                {h}
              </button>
              <span>:</span>
              <button
                type="button"
                aria-label="Pick minutes"
                aria-pressed={!hours}
                onClick={() => selectHours(false)}
              >
                {m}
              </button>
            </div>
            {period}
          </div>
        </div>
      )}
      <div className="timeHint">
        <small>
          {manual
            ? valid
              ? "Enter a 12-hour time"
              : "Use 1 to 12 for hours and 00 to 59 for minutes."
            : "Tap or drag to set " + (hours ? "hours" : "minutes")}
        </small>
        <button
          type="button"
          className="link"
          onClick={() => {
            const [a, b] = stamp().slice(11, 16).split(":");
            setH(pad(+a % 12 || 12));
            setM(b);
            setPm(+a >= 12);
          }}
        >
          Now
        </button>
      </div>
      <div className="timeActions">
        <button type="button" onClick={close}>
          Cancel
        </button>
        <button
          type="button"
          className="primary"
          disabled={!valid}
          onClick={() => apply(pad((+h % 12) + (pm ? 12 : 0)) + ":" + pad(+m))}
        >
          {valid
            ? "Set " + pad(+h) + ":" + pad(+m) + (pm ? " PM" : " AM")
            : "Set time"}
        </button>
      </div>
    </dialog>
  );
}
