import { isTauri } from "@/lib/utils";

/** In the desktop app a link has to be handed to the browser; on the web it just opens. */
export function openLink(e: React.MouseEvent<HTMLAnchorElement>) {
  if (!isTauri()) return;
  e.preventDefault();
  const url = e.currentTarget.getAttribute("href");
  void import("@tauri-apps/api/core").then(({ invoke }) => invoke("open_credit_link", { url }));
}
