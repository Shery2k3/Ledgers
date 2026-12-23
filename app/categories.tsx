import { useState } from "react";
import {
  Utensils,
  Fuel,
  ReceiptText,
  CreditCard,
  Car,
  ShoppingBag,
  Users,
  HeartPulse,
  BriefcaseBusiness,
  Tag,
  Sparkles,
  Headphones,
  Clapperboard,
  Gift,
  Undo2,
  Dumbbell,
  Phone,
  House,
  Coffee,
  ShoppingBasket,
  GraduationCap,
  Plane,
  PawPrint,
  Gamepad2,
  Wallet,
  BookOpen,
  Shirt,
  Wifi,
} from "lucide-react";
import type { Book } from "./ledger";

const icons = {
  Food: Utensils,
  Fuel,
  Bills: ReceiptText,
  Payments: CreditCard,
  Transportation: Car,
  Shopping: ShoppingBag,
  Social: Users,
  Health: HeartPulse,
  Salary: BriefcaseBusiness,
  Other: Tag,
  Beauty: Sparkles,
  Electronics: Headphones,
  Entertainment: Clapperboard,
  Grants: Gift,
  Refunds: Undo2,
  Sport: Dumbbell,
  Telephone: Phone,
  Household: House,
  Coffee,
  Groceries: ShoppingBasket,
  Education: GraduationCap,
  Travel: Plane,
  Pets: PawPrint,
  Games: Gamepad2,
  Wallet,
  Books: BookOpen,
  Clothing: Shirt,
  Internet: Wifi,
  Tea: Coffee,
};
const colors = [
  "#ffad69",
  "#ff7579",
  "#8caaff",
  "#5cdec8",
  "#66caff",
  "#ed8dd0",
  "#b49aff",
  "#8ed979",
  "#89efb9",
  "#a3afbd",
  "#f895ab",
  "#61d5eb",
  "#ffda70",
  "#abd77a",
  "#74deb1",
  "#f88958",
  "#8998ff",
  "#d8ad84",
];
const names = Object.keys(icons) as (keyof typeof icons)[];
export function appearance(book: Book, category: string) {
  const saved = book.styles?.[category];
  const index = names.findIndex(
    (n) => n.toLowerCase() === category.trim().toLowerCase(),
  );
  const fallback = Array.from(category).reduce(
    (a, c) => (a * 31 + c.charCodeAt(0)) >>> 0,
    0,
  );
  return {
    icon: names.find((n) => n === saved?.icon) ?? names[index] ?? "Other",
    color:
      saved?.color || colors[(index < 0 ? fallback : index) % colors.length],
  };
}
export function Badge({ book, category }: { book: Book; category: string }) {
  const { icon, color } = appearance(book, category);
  const Icon = icons[icon];
  return (
    <i className="badge" style={{ color, background: color + "1c" }}>
      <Icon aria-hidden />
    </i>
  );
}
export function CategoryFields({ book, edit }: { book: Book; edit: string }) {
  const [title, setTitle] = useState(edit);
  const base = appearance(book, edit || title);
  const [icon, setIcon] = useState<keyof typeof icons>(),
    [color, setColor] = useState("");
  const selected = icon || base.icon,
    tint = color || base.color;
  return (
    <>
      <label>
        Name
        <input
          required
          name="name"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <input type="hidden" name="icon" value={selected} />
      <input type="hidden" name="color" value={tint} />
      <small>Icon · {selected}</small>
      <div className="palette">
        {names.map((n) => {
          const Icon = icons[n];
          return (
            <button
              key={n}
              title={n}
              aria-pressed={selected === n}
              type="button"
              style={{ color: tint }}
              onClick={() => setIcon(n)}
            >
              <Icon />
            </button>
          );
        })}
      </div>
      <small>Color</small>
      <div className="palette">
        {colors.map((c) => (
          <button
            type="button"
            key={c}
            aria-label={"Color " + c}
            aria-pressed={tint === c}
            onClick={() => setColor(c)}
          >
            <span style={{ background: c }} />
          </button>
        ))}
      </div>
    </>
  );
}
export function CategoryPicker({
  categories,
  book,
  value,
  set,
}: {
  book: Book;
  categories: string[];
  value: string;
  set: (s: string) => void;
}) {
  const [open, toggle] = useState(false);
  return (
    <div className="picker">
      <label>
        Category
        <button
          type="button"
          aria-expanded={open}
          onClick={() => toggle(!open)}
        >
          <Badge book={book} category={value} />
            {value || "Choose category"} ▾
        </button>
      </label>
      {open && (
        <div className="options">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={c === value}
              onClick={() => {
                set(c);
                toggle(false);
              }}
            >
              <Badge book={book} category={c} />
              {c}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
