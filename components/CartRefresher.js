"use client";

import { useEffect } from "react";
import { useCart } from "./CartProvider";

// Перечитать корзину в шапке после оплаты: купленные товары из неё уже убраны на сервере.
export default function CartRefresher() {
  const { refreshCart } = useCart();
  useEffect(() => {
    refreshCart();
  }, [refreshCart]);
  return null;
}
