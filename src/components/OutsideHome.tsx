"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Muestra su contenido en todas las páginas menos el inicio (que ya tiene su propio buscador grande). */
export function OutsideHome({ children }: { children: ReactNode }) {
  return usePathname() === "/" ? null : <>{children}</>;
}
