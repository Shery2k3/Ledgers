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

export async function statementPdf(
  data: ReturnType<typeof statement>,
  issued: string,
) {
  const net = data.owed - data.credit;
  return renderPdf({
    heading: "Debt statement",
    subtitle: data.person,
    issued,
    signed: false,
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
    note: "All amounts in PKR",
    sections: [
      ["Outstanding items", data.open],
      ["Full history", data.history],
      ["Archive  /  Excluded from balance", data.archive],
    ],
  });
}

export function transactionsPdf(data: Transactions, issued: string) {
  const { from, to, account, scope } = data.filters;
  const range = date(from + "T00:00") + " - " + date(to + "T00:00");
  return renderPdf({
    heading: "Transaction statement",
    issued,
    subtitle: range + "  /  " + (account || "All accounts"),
    signed: true,
    summary: ["Income", "My spending", "Cash change"],
    totals: [data.income, data.spend, data.cash],
    note: "PKR   /   Amount is the full entry value. My spending counts only your share.",
    sections: [[scope + " (" + data.rows.length + ")", data.rows]],
  });
}

type Rows = ReturnType<typeof statement>["open"];
async function renderPdf({
  heading: reportTitle,
  subtitle,
  issued,
  signed,
  summary,
  totals,
  note,
  sections,
}: {
  signed: boolean;
  heading: string;
  subtitle: string;
  issued: string;
  summary: string[];
  totals: number[];
  note: string;
  sections: [string, Rows][];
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
      if (regular.widthOfTextAtSize(text, size) <= max) {
        page.drawText(text, {
          x,
          y: height - top,
          font: regular,
          size,
          color: ink,
        });
        return;
      }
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
  async function start() {
    page = pdf.addPage(PageSizes.A4);
    y = 46;
    print("Ledgers", 40, 15, teal, true);
    print("Issued " + date(issued), right, 10, muted, false, true);
    y = 68;
    rule();
    y = 98;
    print(reportTitle, 40, 20, ink, true);
    y += 22;
    await label(subtitle, 40, y, 13, right - 40);
    y += 24;
  }
  await start();

  page!.drawRectangle({
    x: 40,
    y: height - y - 78,
    width: right - 40,
    height: 78,
    color: rgb(0.91, 0.97, 0.95),
  });
  y += 25;
  print(summary[0], 54, 10, muted);
  print(summary[1], 216, 10, muted);
  print(summary[2], right - 14, 10, teal, true, true);
  y += 29;
  print(amount(totals[0]), 54, 12, ink, true);
  print(amount(totals[1]), 216, 12, ink, true);
  const sign = signed && totals[2] < 0 ? "-" : "";
  print(sign + amount(totals[2]), right - 14, 13, teal, true, true);
  y += 44;
  print(note, 40, 10, muted);
  y += 34;
  async function section(title: string, rows: Rows) {
    async function heading() {
      if (y > 704) await start();
      print(title, 40, 14, ink, true);
      y += 25;
      print("Date", 40, 9, muted);
      print("Description", 124, 9, muted);
      print("Details", 311, 9, muted);
      print("Amount (PKR)", right, 9, muted, false, true);
      y += 10;
      rule();
    }
    await heading();
    for (const row of rows) {
      if (y > 746) {
        await start();
        await heading();
      }
      y += 21;
      print(date(row.date), 40, 10, muted);
      await label(row.title, 124, y, 10, 174);
      await label(row.detail, 311, y, 10, 119);
      print(amount(row.amount), right, 10, ink, true, true);
      y += 12;
      rule();
    }
    y += 34;
  }
  for (const [title, rows] of sections) {
    if (rows.length) await section(title, rows);
    else if (title === "Outstanding items") {
      print("All settled. No outstanding items.", 40, 12, teal, true);
      y += 36;
    }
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
