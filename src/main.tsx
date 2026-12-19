import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { online } from "./lib/api";
import { forgetLegacy } from "./lib/journal";

const isAdmin = online && location.pathname === "/admin";
if (!isAdmin) forgetLegacy();
if (location.hash)
  history.replaceState(null, "", location.pathname + location.search);
const Page =
  import.meta.env.VITE_LOCAL_ONLY !== "yes" && isAdmin
    ? (await import("./admin/Admin")).default
    : App;
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
