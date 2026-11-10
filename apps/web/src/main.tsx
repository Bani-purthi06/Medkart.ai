import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import PlatformCard, {
  PlatformName,
  PlatformResult,
} from "./features/comparison-results/PlatformCard";
import "./styles.css";

type View = "compare" | "prescription" | "safety" | "watchlist" | "account";

function AuthScreen({ onAuthenticated }: { onAuthenticated: () => void }) {
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!response.ok) throw new Error("Unable to sign in");
      const data = await response.json() as { token?: string };
      if (data.token) localStorage.setItem("medkart-token", data.token);
      onAuthenticated();
    } catch {
      setError("The account service is offline. Start the backend on port 4000 and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-form-panel">
          <div className="auth-brand">◈ <strong>Medkart.ai</strong></div>
          <p className="auth-kicker">{mode === "signup" ? "Create your Medkart account" : "Welcome back to Medkart"}</p>
          <p className="auth-subtitle">Track prices, prescriptions, alerts, and safety checks.</p>
          <form className="auth-form" onSubmit={submit}>
            {mode === "signup" && <label>Full name<input required placeholder="John Doe" /></label>}
            <label>Email<input required type="email" placeholder="you@example.com" /></label>
            {mode === "signup" && <label>Phone<input placeholder="+91 9876543210" /></label>}
            <label>Password<input required type="password" placeholder="••••••••" /></label>
            {mode === "signup" && <label>Confirm password<input required type="password" placeholder="••••••••" /></label>}
            {mode === "signup" && <label className="terms"><input required type="checkbox" /> I agree to the <button type="button">terms and conditions</button></label>}
            {error && <p className="auth-error">{error}</p>}
            <button className="auth-submit" type="submit">{loading ? "Connecting..." : mode === "signup" ? "Create account" : "Sign in"}</button>
          </form>
          <p className="auth-switch">{mode === "signup" ? "Already have an account?" : "New to Medkart?"} <button type="button" onClick={() => setMode(mode === "signup" ? "login" : "signup")}>{mode === "signup" ? "Sign in" : "Create an account"}</button></p>
        </div>
        <div className="auth-story">
          <div className="auth-story-icon">◈</div>
          <p className="auth-brand-name">Medkart.ai</p>
          <p className="auth-tagline">AI-Powered Medicine Price Comparison</p>
          <p className="auth-description">Join thousands of patients saving money on medicines.</p>
          <div className="auth-feature"><span>♢</span><div><strong>Order Safely</strong><small>Get RAG-based drug interaction warnings before you buy.</small></div></div>
          <div className="auth-dots"><b /> <i /> <i /></div>
        </div>
      </section>
    </main>
  );
}

const demoResults: PlatformResult[] = [
  { platform: "1mg", price: 128.5, mrp: 155, discount: 17, deliveryEstimate: "tomorrow", inStock: true, rankScore: 0.96 },
  { platform: "pharmeasy", price: 134, mrp: 155, discount: 14, deliveryEstimate: "2 days", inStock: true, rankScore: 0.9 },
  { platform: "netmeds", price: 142.75, mrp: 155, discount: 8, deliveryEstimate: "2 days", inStock: true, rankScore: 0.81, anomalyFlag: { isAnomalous: true, deviationFromNppa: 0.12, explanation: "This listing is above the expected regulated price range." } },
  { platform: "truemeds", price: 130, mrp: 155, discount: 16, deliveryEstimate: "3 days", inStock: true, rankScore: 0.87 },
  { platform: "apollo24x7", price: 136.2, mrp: 155, discount: 12, deliveryEstimate: "tomorrow", inStock: false, rankScore: 0.7, isStale: true },
];

const navItems: Array<{ id: View; label: string; icon: string }> = [
  { id: "compare", label: "Compare prices", icon: "⌕" },
  { id: "prescription", label: "Scan prescription", icon: "＋" },
  { id: "safety", label: "Safety check", icon: "✓" },
  { id: "watchlist", label: "Watchlist", icon: "☆" },
];

async function requestJson<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, options);
  if (!response.ok) throw new Error("The API is unavailable");
  return response.json() as Promise<T>;
}

async function prepareImageForOcr(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || typeof createImageBitmap !== "function") return file;

  const image = await createImageBitmap(file);
  const scale = Math.min(1, 2200 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) return file;

  context.filter = "grayscale(1) contrast(1.3)";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob || file), "image/png"));
}

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(() => Boolean(localStorage.getItem("medkart-token")));
  const [view, setView] = useState<View>("compare");
  const [query, setQuery] = useState("Atorvastatin 10mg");
  const [results, setResults] = useState<PlatformResult[]>(demoResults);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("Demo data is shown until the API is connected.");
  const [medicines, setMedicines] = useState("Atorvastatin 10mg\nAspirin 75mg");
  const [safetyResults, setSafetyResults] = useState<Array<{ summary: string; severity?: string }>>([]);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [ocrText, setOcrText] = useState("");

  const search = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setMessage("");
    try {
      const data = await requestJson<{ query: string; results: Array<{ platform: string; price: number; trustScore: number; anomalyScore: number }> }>("/compare/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });
      setResults(data.results.map((item) => ({
        platform: (item.platform.toLowerCase() as PlatformName),
        price: item.price,
        mrp: item.price,
        discount: 0,
        deliveryEstimate: "2 days",
        inStock: true,
        rankScore: item.trustScore / 100,
        anomalyFlag: item.anomalyScore > 9 ? { isAnomalous: true, deviationFromNppa: item.anomalyScore / 100, explanation: "The API marked this listing for review." } : undefined,
      })));
      setMessage("Live results loaded from the comparison API.");
    } catch {
      setResults(demoResults);
      setMessage("Showing demo results. Start the backend on port 4000 for live data.");
    } finally {
      setLoading(false);
    }
  };

  const checkSafety = async () => {
    const list = medicines.split("\n").map((item) => item.trim()).filter(Boolean);
    try {
      const data = await requestJson<{ results: Array<{ summary: string; severity?: string }> }>("/interactions/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ medicines: list }),
      });
      setSafetyResults(data.results);
    } catch {
      setSafetyResults([{ summary: "The safety API is offline. Start the backend to check this medicine combination." }]);
    }
  };

  const uploadPrescription = async (file: File) => {
    setFileName(file.name);
    setOcrText("");
    setMessage("Preparing image for OCR...");
    try {
      const form = new FormData();
      form.append("image", await prepareImageForOcr(file), file.name);
      const data = await requestJson<{ rawText: string; cleanedText: string; confidence?: number }>("/prescriptions/upload", { method: "POST", body: form });
      const extractedText = data.cleanedText || data.rawText || "";
      setOcrText(extractedText);
      setMessage(extractedText ? `OCR complete${typeof data.confidence === "number" ? ` (${data.confidence.toFixed(0)}% confidence)` : ""}. Review the extracted text below before comparing.` : "OCR returned no readable text. Try a sharper, well-lit image.");
    } catch (error) {
      setOcrText("");
      setMessage(error instanceof Error ? error.message : "OCR failed. Check the backend and try again.");
    }
  };

  const cheapest = Math.min(...results.map((result) => result.price));
  const nextPrice = [...results].map((result) => result.price).sort((a, b) => a - b)[1] ?? cheapest;

  if (!isAuthenticated) return <AuthScreen onAuthenticated={() => setIsAuthenticated(true)} />;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-mark">medkart<span>.ai</span></div>
        <p className="sidebar-kicker">Medicine intelligence</p>
        <nav>
          {navItems.map((item) => <button className={view === item.id ? "nav-item active" : "nav-item"} key={item.id} onClick={() => setView(item.id)}><span>{item.icon}</span>{item.label}</button>)}
        </nav>
        <button className={view === "account" ? "nav-item active account-link" : "nav-item account-link"} onClick={() => setView("account")}><span>◯</span>Account</button>
      </aside>

      <main className="main-content">
        <header className="topbar"><div><span className="status-dot" /> Local workspace</div><div className="avatar">DU</div></header>

        {view === "compare" && <section className="page-section">
          <div className="page-intro"><p className="eyebrow">Price intelligence</p><h1>Spend less on the medicines you need.</h1><p>Compare verified prices, spot suspicious listings, and understand every recommendation before you buy.</p></div>
          <form className="search-panel" onSubmit={search}><span className="search-icon">⌕</span><input aria-label="Search medicine" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a medicine by name" /><button className="primary-button" type="submit">{loading ? "Checking..." : "Compare prices"}</button></form>
          {message && <p className="notice">{message}</p>}
          <div className="results-heading"><div><p className="eyebrow">Comparison results</p><h2>{query || "Your medicine"}</h2></div><div className="result-summary"><strong>{results.length}</strong> platforms checked</div></div>
          <div className="results-grid">{results.map((result) => <PlatformCard key={result.platform} result={result} isCheapest={result.price === cheapest} savingsPercent={result.price === cheapest ? ((nextPrice - cheapest) / nextPrice) * 100 : undefined} onViewDetails={(platform) => setMessage(`${platform} details selected. Live checkout links will be provided by the platform connector.`)} />)}</div>
        </section>}

        {view === "prescription" && <section className="page-section narrow"><p className="eyebrow">OCR prescription reading</p><h1>Turn a prescription photo into a shopping list.</h1><p className="section-copy">Upload a clear image and Medkart will extract the medicine text for your review before comparison.</p><label className="upload-zone"><span className="upload-icon">＋</span><strong>{fileName || "Choose prescription image"}</strong><small>PNG or JPG, up to 10 MB</small><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadPrescription(file); }} /></label>{message && <p className="notice">{message}</p>}{ocrText && <div className="ocr-result"><div><p className="eyebrow">Extracted text</p><p className="ocr-text">{ocrText}</p></div><button className="secondary-button" onClick={() => { setQuery(ocrText); setView("compare"); }}>Compare extracted text</button></div>}</section>}

        {view === "safety" && <section className="page-section narrow"><p className="eyebrow">Safety layer</p><h1>Check medicine interactions.</h1><p className="section-copy">Add one medicine per line. The safety engine returns a plain-language explanation of known interactions.</p><textarea className="medicine-input" value={medicines} onChange={(event) => setMedicines(event.target.value)} /><button className="primary-button" onClick={() => void checkSafety()}>Run safety check</button><div className="safety-list">{safetyResults.length === 0 ? <div className="empty-state">No check run yet.</div> : safetyResults.map((item, index) => <article className="safety-card" key={index}><span className="safety-icon">✓</span><div><strong>{item.severity || "Review result"}</strong><p>{item.summary}</p></div></article>)}</div></section>}

        {view === "watchlist" && <section className="page-section narrow"><p className="eyebrow">Price tracking</p><h1>Keep an eye on the medicines you buy often.</h1><p className="section-copy">Save a medicine to receive a single place for future price checks.</p><div className="watch-add"><input aria-label="Medicine to watch" placeholder="Medicine name" onKeyDown={(event) => { if (event.key === "Enter" && event.currentTarget.value.trim()) { setWatchlist([...watchlist, event.currentTarget.value.trim()]); event.currentTarget.value = ""; } }} /><button className="primary-button" onClick={() => setMessage("Press Enter after typing a medicine to add it.")}>Add to watchlist</button></div><div className="watch-list">{watchlist.length === 0 ? <div className="empty-state">Your watchlist is empty.</div> : watchlist.map((medicine) => <div className="watch-item" key={medicine}><span>☆</span>{medicine}<small>Ready for next price check</small></div>)}</div></section>}

        {view === "account" && <section className="page-section narrow"><p className="eyebrow">Your account</p><h1>Welcome back, Demo User.</h1><div className="profile-card"><div className="large-avatar">DU</div><div><strong>Demo User</strong><p>Patient account · local development</p></div></div><button className="primary-button" onClick={() => setMessage("Demo login is already active. The auth endpoint is ready for integration.")}>Refresh account</button></section>}
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);
