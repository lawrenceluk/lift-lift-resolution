import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

import { isPrototype } from "./lib/prototype";

createRoot(document.getElementById("root")!).render(<>
  {isPrototype && <div className="bg-amber-50 border-b border-amber-200 px-3 py-2 text-center text-xs text-amber-900">Prototype · sample data · saved on this device only <button className="underline ml-2" onClick={() => { localStorage.removeItem('llr_prototype_v2'); location.href = '/prototype-workout'; }}>Reset demo</button></div>}
  <App />
</>);
