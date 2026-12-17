import { CartProvider } from "@/components/CartProvider";
import Header from "@/components/Header";
import CartDrawer from "@/components/CartDrawer";
import ShopperChat from "@/components/ShopperChat";

// Оформление магазина: шапка с корзиной, панель корзины и чат помощника.
// Админка (/admin) живёт отдельно и этот layout не использует.
export default function ShopLayout({ children }) {
  return (
    <CartProvider>
      <Header />
      <div className="flex flex-1 flex-col">{children}</div>
      <CartDrawer />
      <ShopperChat />
    </CartProvider>
  );
}
