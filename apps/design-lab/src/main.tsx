import { createRoot } from "react-dom/client";
import "./engines/engines.css";
import "./parts.css";
import "./lab/lab.css";
import { App } from "./lab/App";

createRoot(document.getElementById("root")!).render(<App />);
