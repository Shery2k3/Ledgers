import {
  PDFDocument,
  StandardFonts,
  rgb,
  PageSizes,
  type PDFPage,
} from "pdf-lib";
import type { Transactions } from "./transactions";
import type { statement } from "./statement";

const ink = rgb(0.09, 0.16, 0.21),
  muted = rgb(0.31, 0.39, 0.44),
  teal = rgb(0.02, 0.38, 0.32);
const amount = (n: number) =>
  Math.abs(n / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const date = (d: string) =>
  new Date(d).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const white = rgb(1, 1, 1),
  navy = rgb(0.07, 0.17, 0.22),
  rust = rgb(0.66, 0.24, 0.13);
const palettes = {
  current: [teal, rgb(0.87, 0.96, 0.92)],
  history: [rgb(0.22, 0.29, 0.54), rgb(0.91, 0.93, 0.99)],
  archive: [rgb(0.44, 0.32, 0.19), rgb(0.97, 0.94, 0.88)],
};
type Row = ReturnType<typeof statement>["open"][number] & { cash?: number };
type Section = {
  title: string;
  hint: string;
  tone: keyof typeof palettes;
  rows: Row[];
};
export async function statementPdf(
  data: ReturnType<typeof statement>,
  issued: string,
) {
  const net = data.owed - data.credit;
  return renderPdf({
    heading: "Debt statement",
    subtitle:
      (data.mine ? "My view   /   With " : "Prepared for ") + data.person,
    issued,
    summary: [
      "You owe",
      "Owed to you",
      net > 0
        ? "Net amount you owe"
        : net < 0
          ? "Net amount owed to you"
          : "Net balance",
    ],
    totals: [data.owed, data.credit, net],
    sections: [
      {
        title: "Outstanding",
        hint: "Remaining amounts as of the issue date",
        tone: "current",
        rows: data.open,
      },
      {
        title: "Full history",
        hint: "Original entries and payments. Do not add these to the balance.",
        tone: "history",
        rows: data.history,
      },
      {
        title: "Archived entries",
        hint: "For reference only. Excluded from the balance.",
        tone: "archive",
        rows: data.archive,
      },
    ],
  });
}
export function transactionsPdf(data: Transactions, issued: string) {
  const { from, to, account, scope } = data.filters;
  const sections: Section[] = [];
  for (const archived of [false, true]) {
    let month = "";
    for (const row of data.rows) {
      if ((row.kind === "Archived") !== archived) continue;
      const key = row.date.slice(0, 7);
      if (key !== month) {
        month = key;
        const title = new Date(month + "-01T12:00").toLocaleDateString(
          "en-GB",
          { month: "long", year: "numeric" },
        );
        sections.push({
          title: archived ? "Archive  /  " + title : title,
          tone: archived ? "archive" : "current",
          hint: archived
            ? "Imported for reference only."
            : "Amounts show full entries. Spending includes only your share.",
          rows: [],
        });
      }
      sections[sections.length - 1].rows.push(row);
    }
  }
  return renderPdf({
    heading: "Transaction statement",
    issued,
    transactions: true,
    subtitle:
      date(from + "T00:00") +
      "  -  " +
      date(to + "T00:00") +
      "    /    " +
      scope +
      "    /    " +
      (account || "All accounts"),
    summary: ["Income", "My spending", "Net cash change"],
    totals: [data.income, data.spend, data.cash],
    sections,
  });
}
const change = (n: number) => (n < 0 ? "-" : n > 0 ? "+" : "") + amount(n);
async function renderPdf({
  heading: reportTitle,
  subtitle,
  issued,
  transactions,
  summary,
  totals,
  sections,
}: {
  heading: string;
  subtitle: string;
  issued: string;
  transactions?: boolean;
  summary: string[];
  totals: number[];
  sections: Section[];
}) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const [width, height] = PageSizes.A4;
  const right = width - 40;
  let page: PDFPage,
    y = 0;

  // Use the device's shaping and fallback fonts for names outside WinAnsi.
  async function label(
    value: string,
    x: number,
    top: number,
    size: number,
    max: number,
  ) {
    const text = value.replace(/\s+/g, " ").trim();
    try {
      let fitted = text;
      if (regular.widthOfTextAtSize(text, size) > max) {
        while (fitted && regular.widthOfTextAtSize(fitted + "...", size) > max)
          fitted = fitted.slice(0, -1);
        fitted += "...";
      }
      page.drawText(fitted, {
        x,
        y: height - top,
        font: regular,
        size,
        color: ink,
      });
      return;
    } catch {
      /* Unsupported glyphs are rendered below. */
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(max * 3);
    canvas.height = size * 6;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(3, 3);
    ctx.font = size + "px sans-serif";
    ctx.fillStyle = "#172936";
    const chars = Array.from(text.slice(0, 300));
    while (chars.length && ctx.measureText(chars.join("") + "…").width > max)
      chars.pop();
    ctx.fillText(
      chars.join("") + (chars.join("") === text ? "" : "…"),
      0,
      size * 1.35,
      max,
    );
    const image = await pdf.embedPng(canvas.toDataURL());
    page.drawImage(image, {
      x,
      y: height - top - size * 0.65,
      width: max,
      height: size * 2,
    });
  }
  function print(
    text: string,
    x: number,
    size = 10,
    color = ink,
    strong = false,
    end = false,
  ) {
    const font = strong ? bold : regular;
    page.drawText(text, {
      x: end ? x - font.widthOfTextAtSize(text, size) : x,
      y: height - y,
      size,
      color,
      font,
    });
  }
  function rule() {
    page.drawLine({
      start: { x: 40, y: height - y },
      end: { x: right, y: height - y },
      thickness: 0.6,
      color: rgb(0.83, 0.88, 0.88),
    });
  }

  function block(
    x: number,
    top: number,
    w: number,
    h: number,
    color: typeof ink,
  ) {
    page.drawRectangle({ x, y: height - top - h, width: w, height: h, color });
  }
  function figure(
    text: string,
    x: number,
    size: number,
    max: number,
    color = ink,
    end = false,
  ) {
    print(
      text,
      x,
      Math.min(size, (size * max) / bold.widthOfTextAtSize(text, size)),
      color,
      true,
      end,
    );
  }
  async function start() {
    page = pdf.addPage(PageSizes.A4);
    const first = pdf.getPageCount() === 1;
    block(40, 32, 5, 16, teal);
    y = 45;
    print("Ledgers", 52, 15, teal, true);
    print(
      "Issued " + date(issued) + "    /    PKR",
      right,
      10,
      muted,
      false,
      true,
    );
    y = first ? 88 : 76;
    print(reportTitle, 40, first ? 25 : 16, navy, true);
    y += 20;
    await label(subtitle, 40, y, 11, right - 40);
    y += 20;
    if (!first) return;
    block(40, y, right - 40, 85, navy);
    y += 26;
    print(summary[2], 56, 11, rgb(0.62, 0.94, 0.81), true);
    print(summary[0], 311, 10, white);
    print(summary[1], 435, 10, white);
    y += 35;
    figure(
      transactions ? change(totals[2]) : amount(totals[2]),
      56,
      27,
      231,
      white,
    );
    figure(amount(totals[0]), 311, 15, 112, white);
    figure(amount(totals[1]), 435, 15, 108, white);
    y += 48;
  }
  await start();
  for (const { title, hint, tone, rows } of sections) {
    if (!rows.length && tone !== "current") continue;
    const [accent, tint] = palettes[tone];
    async function heading(continued = false) {
      if (y + 120 > 780) await start();
      block(40, y, right - 40, 49, tint);
      block(40, y, 4, 49, accent);
      y += 20;
      print(title + (continued ? "   (continued)" : ""), 53, 14, accent, true);
      print(
        rows.length + " " + (rows.length === 1 ? "entry" : "entries"),
        right - 12,
        10,
        accent,
        true,
        true,
      );
      y += 17;
      print(
        rows.length ? hint : "All settled. No outstanding items.",
        53,
        10,
        ink,
      );
      y += 12;
      if (!rows.length) return;
      y += 21;
      print("Date", 50, 9, muted, true);
      print("Description", 130, 9, muted, true);
      if (!transactions) print("Direction", 325, 9, muted, true);
      else print("Amount", right - 125, 9, muted, true, true);
      print(
        transactions
          ? "Cash change"
          : tone === "current"
            ? "Remaining"
            : "Amount",
        right - 10,
        9,
        muted,
        true,
        true,
      );
      y += 10;
      rule();
    }
    await heading();
    const h = transactions ? 44 : 34;
    for (const [i, row] of rows.entries()) {
      if (y + h > 780) {
        await start();
        await heading(true);
      }
      if (i % 2) block(40, y, right - 40, h, rgb(0.966, 0.977, 0.98));
      y += transactions ? 18 : 21;
      print(date(row.date), 50, 10, muted);
      await label(row.title, 130, y, 11, transactions ? 184 : 185);
      if (transactions) {
        figure(amount(row.amount), right - 125, 11, 104, ink, true);
        const cash = row.cash ?? 0;
        figure(
          cash ? change(cash) : "\u2013",
          right - 10,
          11,
          107,
          cash > 0 ? teal : cash < 0 ? rust : muted,
          true,
        );
        y += 14;
        print(row.date.slice(11, 16), 50, 9, muted);
        await label(row.detail, 130, y, 9, 270);
        y += 12;
      } else {
        print(row.detail, 325, 10, accent, true);
        figure(amount(row.amount), right - 10, 11, 108, ink, true);
        y += 13;
      }
    }
    y += 23;
  }
  pdf.getPages().forEach((p, i) => {
    page = p;
    y = 792;
    rule();
    y += 18;
    print("Ledgers   /   " + reportTitle, 40, 9, muted);
    print(
      "Page " + (i + 1) + " of " + pdf.getPageCount(),
      right,
      9,
      muted,
      false,
      true,
    );
  });
  return pdf.save();
}
