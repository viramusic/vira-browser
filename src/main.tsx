import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import UpdatePrompt from "./components/UpdatePrompt";
import MiniPlayer from "./views/MiniPlayer";
import "./styles/index.css";

// No browser menu (Back, Reload, Print…). Text fields keep theirs for copy and paste.
document.addEventListener("contextmenu", (e) => {
    if (!(e.target as Element).closest?.("input, textarea")) e.preventDefault();
});

const isMini =
    new URLSearchParams(window.location.search).get("window") === "mini";

ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
        {isMini ? (
            <MiniPlayer />
        ) : (
            <>
                <App />
                <UpdatePrompt />
            </>
        )}
    </React.StrictMode>,
);
