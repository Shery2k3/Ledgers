import "@fontsource-variable/manrope";
import "./style.css";
export const metadata = {
  title: "Ledgers",
  description: "Personal spending and shared bills",
  icons: { icon: "/mark.svg", apple: "/apple-touch-icon.png" },
};
export const viewport = { themeColor: "#101113" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
