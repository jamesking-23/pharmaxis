import { createRoot } from "react-dom/client";
import "./app/ax.css";
import "./lab/lab.css";
import { App } from "./lab/App";

createRoot(document.getElementById("root")!).render(<App />);
