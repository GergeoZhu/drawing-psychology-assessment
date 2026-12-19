import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { forgetLegacy } from "./lib/journal";

forgetLegacy();
if (location.hash)
  history.replaceState(null, "", location.pathname + location.search);
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
