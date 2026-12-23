import "@fontsource-variable/outfit";
import "./style.css";
import "./polish.css";
import "./planning.css";
import "./person.css";
import "./quick/quick.css";
export const metadata = {
  title: "Ledgers",
  description: "Personal spending and shared bills",
  icons: { icon: "/mark.svg", apple: "/apple-touch-icon.png" },
};
export const viewport = { themeColor: "#0d1117" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
