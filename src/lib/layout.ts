import { createContext, useContext } from "react";
import type { LayoutId } from "@/types";

/** Which layout the app is drawn in, for the parts that differ between them. */
export const LayoutContext = createContext<LayoutId>("classic");
export const useLayout = () => useContext(LayoutContext);

export function applyLayoutToDocument(layout: LayoutId | "scratch"): void {
    document.documentElement.dataset.layout = layout;
}
