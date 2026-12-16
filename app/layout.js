import { Onest, Literata } from "next/font/google";
import { CartProvider } from "@/components/CartProvider";
import Header from "@/components/Header";
import CartDrawer from "@/components/CartDrawer";
import ShopperChat from "@/components/ShopperChat";
import "./globals.css";

// Onest — интерфейс и текст; Literata — заголовки и акценты (с курсивом).
const onest = Onest({
  variable: "--font-onest",
  subsets: ["latin", "cyrillic"],
});

const literata = Literata({
  variable: "--font-literata",
  subsets: ["latin", "cyrillic"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});

export const metadata = {
  title: "Bazaar3D — онлайн-супермаркет",
  description: "Прогуляйтесь по 3D-залу, соберите корзину и оплатите онлайн. Цены в сумах.",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="ru"
      className={`${onest.variable} ${literata.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-cream-100 font-sans text-cocoa-800">
        <CartProvider>
          <Header />
          <div className="flex flex-1 flex-col">{children}</div>
          <CartDrawer />
          <ShopperChat />
        </CartProvider>
      </body>
    </html>
  );
}
