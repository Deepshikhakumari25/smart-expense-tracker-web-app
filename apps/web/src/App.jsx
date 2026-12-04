import { useEffect, useState } from "react";
import { Navigate, Route, Routes, NavLink, useNavigate } from "react-router-dom";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, BarChart, Bar, CartesianGrid, Legend
} from "recharts";
import api from "./services/api";

const NAV = [
  ["/", "Dashboard"], ["/transactions", "Transactions"], ["/categories", "Categories"],
  ["/budgets", "Budgets"], ["/recurring", "Recurring"], ["/reports", "Reports"],
  ["/import", "CSV Import"], ["/receipt", "Receipt OCR"], ["/notifications", "Notifications"], ["/settings", "Settings"]
];
const COLORS = ["#10b981", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4"];

function useAuth() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const loadUser = () => {
      const token = localStorage.getItem("expense_token");
      if (!token) { setUser(null); setLoading(false); return; }
      setLoading(true);
      api.get("/auth/me").then(({ data }) => setUser(data)).catch(() => { localStorage.removeItem("expense_token"); setUser(null); }).finally(() => setLoading(false));
    };
    loadUser();
    window.addEventListener("expense-auth-change", loadUser);
    return () => window.removeEventListener("expense-auth-change", loadUser);
  }, []);
  return { user, loading };
}

function Shell({ children, user }) {
  const navigate = useNavigate();
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const on = () => setOffline(false), off = () => setOffline(true);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  return (
    <div className="app-shell">
      <aside>
        <div className="brand"><span className="brand-mark">SE</span><strong>Expense</strong></div>
        <nav>{NAV.map(([to, label]) => <NavLink end={to === "/"} key={to} to={to}>{label}</NavLink>)}</nav>
        <button className="logout" onClick={() => { localStorage.removeItem("expense_token"); navigate("/login"); }}>Log out</button>
      </aside>
      <main>
        {offline && <div className="offline">You are offline. Displayed data may be outdated.</div>}
        <header className="topbar"><div><small>Overview</small><strong>{user?.name || "Smart Expense"}</strong></div><span className="avatar">{(user?.name || "U")[0]}</span></header>
        <div className="content">{children}</div>
      </main>
    </div>
  );
}

function AuthPage({ register = false }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const submit = async (event) => {
    event.preventEvent?.();
    event.preventDefault();
    setError("");
    try {
      const { data } = await api.post(`/auth/${register ? "register" : "login"}`, form);
      localStorage.setItem("expense_token", data.token);
      window.dispatchEvent(new Event("expense-auth-change"));
      navigate("/");
    } catch (err) { setError(err.response?.data?.message || "Unable to authenticate"); }
  };
  return <div className="auth-page"><form className="auth-card" onSubmit={submit}>
    <div className="brand"><span className="brand-mark">SE</span><strong>Smart Expense</strong></div>
    <h1>{register ? "Create account" : "Welcome back"}</h1>
    {register && <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>}
    <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label>
    <label>Password<input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} /></label>
    {error && <p className="error">{error}</p>}
    <button className="primary" type="submit">{register ? "Create account" : "Sign in"}</button>
    <p className="auth-switch">{register ? "Already have an account?" : "New here?"} <button type="button" onClick={() => navigate(register ? "/login" : "/register")}>{register ? "Sign in" : "Create account"}</button></p>
  </form></div>;
}

function PageTitle({ title, action }) {
  return <div className="page-title"><div><h1>{title}</h1></div>{action}</div>;
}

function Dashboard() {
  const [summary, setSummary] = useState({ income: 0, expenses: 0, netCashflow: 0 });
  const [cashflow, setCashflow] = useState([]);
  const [categories, setCategories] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    Promise.all([api.get("/reports/summary"), api.get("/reports/cashflow"), api.get("/reports/categories"), api.get("/reports/budgets"), api.get("/transactions?limit=6")])
      .then(([a,b,c,d,e]) => { setSummary(a.data); setCashflow(b.data); setCategories(c.data); setBudgets(d.data); setTransactions(e.data.items); })
      .finally(() => setLoading(false));
  }, []);
  if (loading) return <div className="loading">Loading dashboard...</div>;
  return <>
    <PageTitle title="Financial overview" />
    <div className="stats">
      <Stat label="Total income" value={summary.income} tone="green" />
      <Stat label="Total expenses" value={summary.expenses} tone="red" />
      <Stat label="Net cashflow" value={summary.netCashflow} tone="blue" />
      <Stat label="Monthly savings" value={summary.savings} tone="purple" />
    </div>
    <div className="grid two">
      <section className="card"><h2>Cashflow trend</h2>{cashflow.length ? <ResponsiveContainer width="100%" height={280}><LineChart data={cashflow}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="date"/><YAxis/><Tooltip/><Legend/><Line type="monotone" dataKey="income" stroke="#10b981"/><Line type="monotone" dataKey="expenses" stroke="#ef4444"/></LineChart></ResponsiveContainer> : <Empty />}</section>
      <section className="card"><h2>Spending by category</h2>{categories.length ? <ResponsiveContainer width="100%" height={280}><PieChart><Pie data={categories} dataKey="value" nameKey="name" innerRadius={55} outerRadius={95}>{categories.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]}/>)}</Pie><Tooltip/><Legend/></PieChart></ResponsiveContainer> : <Empty />}</section>
    </div>
    <div className="grid two">
      <section className="card"><h2>Recent transactions</h2>{transactions.length ? <div className="table-wrap"><table><thead><tr><th>Description</th><th>Type</th><th>Amount</th></tr></thead><tbody>{transactions.map(t => <tr key={t.id}><td>{t.description}</td><td><span className={`badge ${t.transactionType === "EXPENSE" ? "expense" : ""}`}>{t.transactionType}</span></td><td>{t.currency} {Number(t.amount).toLocaleString()}</td></tr>)}</tbody></table></div> : <Empty />}</section>
      <section className="card"><h2>Budget utilization</h2>{budgets.length ? <ResponsiveContainer width="100%" height={280}><BarChart data={budgets}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="category.name"/><YAxis/><Tooltip/><Bar dataKey="percentage" fill="#3b82f6" name="Used (%)"/></BarChart></ResponsiveContainer> : <Empty />}</section>
    </div>
  </>;
}
function Stat({ label, value, tone }) { return <div className={`stat ${tone}`}><small>{label}</small><strong>{Number(value).toLocaleString()}</strong></div>; }
function Empty() { return <div className="empty">No data available</div>; }

function Transactions() {
  const [items, setItems] = useState([]), [categories, setCategories] = useState([]), [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ description: "", amount: "", transactionType: "EXPENSE", currency: "INR", date: new Date().toISOString().slice(0,10), categoryId: "" });
  const load = () => Promise.all([api.get("/transactions"), api.get("/categories")]).then(([a,b]) => { setItems(a.data.items); setCategories(b.data); }).finally(() => setLoading(false));
  useEffect(load, []);
  const submit = async (e) => { e.preventDefault(); await api.post("/transactions", { ...form, amount: Number(form.amount), categoryId: form.categoryId || null }); setForm({ ...form, description: "", amount: "" }); load(); };
  const remove = async (id) => { await api.delete(`/transactions/${id}`); load(); };
  return <>
    <PageTitle title="Transactions" />
    <section className="card form-card"><h2>Add transaction</h2><form onSubmit={submit} className="form-grid">
      <input aria-label="Description" placeholder="Description" value={form.description} onChange={e=>setForm({...form,description:e.target.value})} required />
      <input aria-label="Amount" type="number" min="0.01" step="0.01" placeholder="Amount" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})} required />
      <select value={form.transactionType} onChange={e=>setForm({...form,transactionType:e.target.value})}><option>EXPENSE</option><option>INCOME</option></select>
      <select value={form.categoryId} onChange={e=>setForm({...form,categoryId:e.target.value})}><option value="">Auto categorize</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <input aria-label="Date" type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/>
      <select value={form.currency} onChange={e=>setForm({...form,currency:e.target.value})}><option>INR</option><option>USD</option><option>EUR</option><option>GBP</option><option>AED</option></select>
      <button className="primary" type="submit">Add transaction</button>
    </form></section>
    <section className="card"><h2>All transactions</h2>{loading ? <div className="loading">Loading...</div> : items.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Amount</th><th></th></tr></thead><tbody>{items.map(t=><tr key={t.id}><td>{new Date(t.date).toLocaleDateString()}</td><td>{t.description}</td><td>{t.category?.name || "Uncategorized"}</td><td>{t.currency} {Number(t.amount).toLocaleString()}</td><td><button className="danger" onClick={()=>remove(t.id)}>Delete</button></td></tr>)}</tbody></table></div> : <Empty/>}</section>
  </>;
}

function Categories() {
  const [items,setItems]=useState([]),[name,setName]=useState(""),[type,setType]=useState("EXPENSE");
  const load=()=>api.get("/categories").then(r=>setItems(r.data)); useEffect(load,[]);
  const add=async(e)=>{e.preventDefault();await api.post("/categories",{name,type,icon:"tag"});setName("");load()};
  const remove=async(id)=>{await api.delete(`/categories/${id}`);load()};
  return <><PageTitle title="Categories"/><section className="card"><form className="inline-form" onSubmit={add}><input placeholder="Category name" value={name} onChange={e=>setName(e.target.value)} required/><select value={type} onChange={e=>setType(e.target.value)}><option>EXPENSE</option><option>INCOME</option></select><button className="primary">Add</button></form></section><div className="category-grid">{items.map(c=><div className="category" key={c.id}><span>{c.icon}</span><div><strong>{c.name}</strong><small>{c.type}</small></div><button className="danger" onClick={()=>remove(c.id)}>Delete</button></div>)}</div></>;
}

function Budgets() {
  const [items,setItems]=useState([]),[categories,setCategories]=useState([]),[form,setForm]=useState({amount:"",period:"MONTHLY",startOn:new Date().toISOString().slice(0,10),categoryId:"",currency:"INR"});
  const load=()=>Promise.all([api.get("/budgets"),api.get("/categories")]).then(([a,b])=>{setItems(a.data);setCategories(b.data)}); useEffect(load,[]);
  const add=async(e)=>{e.preventDefault();await api.post("/budgets",{...form,amount:Number(form.amount),categoryId:form.categoryId||null});setForm({...form,amount:""});load()};
  const remove=async(id)=>{await api.delete(`/budgets/${id}`);load()};
  return <><PageTitle title="Budgets"/><section className="card"><form className="form-grid" onSubmit={add}><input type="number" min=".01" step=".01" placeholder="Amount" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})} required/><select value={form.period} onChange={e=>setForm({...form,period:e.target.value})}><option>MONTHLY</option><option>WEEKLY</option></select><select value={form.categoryId} onChange={e=>setForm({...form,categoryId:e.target.value})}><option value="">Overall budget</option>{categories.filter(c=>c.type==="EXPENSE").map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><input type="date" value={form.startOn} onChange={e=>setForm({...form,startOn:e.target.value})}/><select value={form.currency} onChange={e=>setForm({...form,currency:e.target.value})}><option>INR</option><option>USD</option><option>EUR</option></select><button className="primary">Create budget</button></form></section><div className="budget-grid">{items.map(b=><div className="budget card" key={b.id}><div><strong>{b.category?.name||"Overall"}</strong><small>{b.period}</small></div><h3>{b.currency} {Number(b.amount).toLocaleString()}</h3><button className="danger" onClick={()=>remove(b.id)}>Delete</button></div>)}</div></>;
}

function Recurring() {
  const [items,setItems]=useState([]),[categories,setCategories]=useState([]);
  const [form,setForm]=useState({description:"",amount:"",currency:"INR",frequency:"MONTHLY",nextRun:new Date().toISOString().slice(0,10),categoryId:""});
  const load=()=>Promise.all([api.get("/recurring"),api.get("/categories")]).then(([a,b])=>{setItems(a.data);setCategories(b.data)});useEffect(load,[]);
  const add=async(e)=>{e.preventDefault();await api.post("/recurring",{...form,amount:Number(form.amount),categoryId:form.categoryId||null});load()};
  const toggle=async(r)=>{await api.patch(`/recurring/${r.id}`,{active:!r.active});load()};
  return <><PageTitle title="Recurring expenses"/><section className="card"><form className="form-grid" onSubmit={add}><input placeholder="Description" value={form.description} onChange={e=>setForm({...form,description:e.target.value})} required/><input type="number" placeholder="Amount" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})} required/><select value={form.frequency} onChange={e=>setForm({...form,frequency:e.target.value})}><option>DAILY</option><option>WEEKLY</option><option>MONTHLY</option><option>YEARLY</option></select><select value={form.categoryId} onChange={e=>setForm({...form,categoryId:e.target.value})}><option value="">Choose category</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><input type="date" value={form.nextRun} onChange={e=>setForm({...form,nextRun:e.target.value})}/><button className="primary">Add rule</button></form></section><div className="table card">{items.map(r=><div className="recurring-row" key={r.id}><div><strong>{r.description}</strong><small>{r.frequency} · {r.currency} {Number(r.amount).toLocaleString()}</small></div><button onClick={()=>toggle(r)}>{r.active?"Pause":"Resume"}</button><button className="danger" onClick={async()=>{await api.delete(`/recurring/${r.id}`);load()}}>Delete</button></div>)}</div></>;
}

function Reports() {
  const [cashflow,setCashflow]=useState([]),[categories,setCategories]=useState([]),[budgets,setBudgets]=useState([]);
  useEffect(()=>{Promise.all([api.get("/reports/cashflow"),api.get("/reports/categories"),api.get("/reports/budgets")]).then(([a,b,c])=>{setCashflow(a.data);setCategories(b.data);setBudgets(c.data)})},[]);
  return <><PageTitle title="Reports & analytics"/><div className="grid two"><section className="card"><h2>Income vs expense</h2><ResponsiveContainer width="100%" height={300}><LineChart data={cashflow}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="date"/><YAxis/><Tooltip/><Legend/><Line dataKey="income" stroke="#10b981"/><Line dataKey="expenses" stroke="#ef4444"/></LineChart></ResponsiveContainer></section><section className="card"><h2>Category distribution</h2><ResponsiveContainer width="100%" height={300}><PieChart><Pie data={categories} dataKey="value" nameKey="name" outerRadius={100}>{categories.map((_,i)=><Cell key={i} fill={COLORS[i%COLORS.length]}/>)}</Pie><Tooltip/><Legend/></PieChart></ResponsiveContainer></section></div><section className="card"><h2>Budget utilization</h2><ResponsiveContainer width="100%" height={300}><BarChart data={budgets}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="category.name"/><YAxis/><Tooltip/><Bar dataKey="percentage" fill="#3b82f6"/></BarChart></ResponsiveContainer></section></>;
}

function ImportPage() {
  const [file,setFile]=useState(null),[mapping,setMapping]=useState({date:"date",description:"description",amount:"amount",transactionType:"type",currency:"currency"}),[result,setResult]=useState(null),[error,setError]=useState("");
  const submit=async(e)=>{e.preventDefault();if(!file)return;const data=new FormData();data.append("file",file);data.append("mapping",JSON.stringify(mapping));try{setError("");const r=await api.post("/import/csv",data);setResult(r.data)}catch(err){setError(err.response?.data?.message||"Import failed")}};
  return <><PageTitle title="CSV import"/><section className="card"><form onSubmit={submit}><input type="file" accept=".csv,text/csv" onChange={e=>setFile(e.target.files[0])}/><div className="mapping-grid">{Object.entries(mapping).map(([key,value])=><label key={key}>{key}<input value={value} onChange={e=>setMapping({...mapping,[key]:e.target.value})}/></label>)}</div><button className="primary">Preview & import</button></form>{error&&<p className="error">{error}</p>}{result&&<div className="import-summary"><h3>Import summary</h3><p>Total rows: {result.totalRows}</p><p>Imported: {result.successfullyImported}</p><p>Duplicates: {result.duplicateRows}</p><p>Failed: {result.failedRows}</p>{result.validationErrors?.map((e,i)=><p className="error" key={i}>Row {e.row}: {e.error}</p>)}</div>}</section></>;
}

function ReceiptPage() {
  const [preview,setPreview]=useState(null),[ocr,setOcr]=useState(null),[error,setError]=useState("");
  const upload=async(e)=>{const file=e.target.files[0];if(!file)return;setPreview(URL.createObjectURL(file));const data=new FormData();data.append("receipt",file);try{setError("");setOcr((await api.post("/receipts",data)).data)}catch(err){setError(err.response?.data?.message||"Upload failed")}};
  const save=async()=>{await api.post("/transactions",{amount:ocr.suggestion.amount,currency:"INR",transactionType:"EXPENSE",description:ocr.suggestion.description,date:ocr.suggestion.date,source:"RECEIPT"});setOcr({...ocr,saved:true})};
  return <><PageTitle title="Receipt OCR"/><section className="card receipt"><div><p className="notice">Simulated OCR — no real OCR model is used.</p><input type="file" accept="image/jpeg,image/png,image/webp" onChange={upload}/>{preview&&<img src={preview} alt="Receipt preview"/>}</div><div>{ocr&&<><h3>Extracted text</h3><pre>{ocr.extractedText}</pre><p>Amount: {ocr.suggestion.amount}</p><p>Date: {ocr.suggestion.date}</p><button className="primary" onClick={save}>{ocr.saved?"Saved":"Confirm and save"}</button></>}{error&&<p className="error">{error}</p>}</div></section></>;
}

function Notifications() {
  const [items,setItems]=useState([]);
  const load=()=>api.get("/notifications").then(r=>setItems(r.data));useEffect(load,[]);
  return <><PageTitle title="Notifications" action={<button className="primary" onClick={async()=>{await api.post("/notifications/read-all");load()}}>Mark all read</button>} />{items.length?<div className="notifications">{items.map(n=><div className={`notification card ${n.read?"read":""}`} key={n.id}><strong>{n.title}</strong><p>{n.message}</p><button onClick={async()=>{await api.patch(`/notifications/${n.id}/read`);load()}}>{n.read?"Read":"Mark read"}</button></div>)}</div>:<section className="card"><Empty/></section>}</>;
}

function Settings() {
  const [user,setUser]=useState(null),[message,setMessage]=useState("");
  useEffect(()=>api.get("/auth/me").then(r=>setUser(r.data)),[]);
  const save=async(e)=>{e.preventDefault();await api.patch("/auth/me",{name:user.name,preferredCurrency:user.preferredCurrency,timezone:user.timezone});setMessage("Settings saved")};
  return <><PageTitle title="Settings"/>{user&&<section className="card"><form className="form-grid" onSubmit={save}><label>Name<input value={user.name} onChange={e=>setUser({...user,name:e.target.value})}/></label><label>Email<input value={user.email} disabled/></label><label>Base currency<select value={user.preferredCurrency} onChange={e=>setUser({...user,preferredCurrency:e.target.value})}><option>INR</option><option>USD</option><option>EUR</option><option>GBP</option><option>AED</option></select></label><label>Timezone<input value={user.timezone} onChange={e=>setUser({...user,timezone:e.target.value})}/></label><button className="primary">Save settings</button></form>{message&&<p>{message}</p>}</section>}</>;
}

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading full">Loading application...</div>;
  const authenticated = !!user;
  return <Routes>
    <Route path="/login" element={authenticated?<Navigate to="/"/>:<AuthPage/>}/>
    <Route path="/register" element={authenticated?<Navigate to="/"/>:<AuthPage register/>}/>
    {authenticated ? <Route path="*" element={<Shell user={user}><Routes>
      <Route path="/" element={<Dashboard/>}/><Route path="/transactions" element={<Transactions/>}/><Route path="/categories" element={<Categories/>}/><Route path="/budgets" element={<Budgets/>}/><Route path="/recurring" element={<Recurring/>}/><Route path="/reports" element={<Reports/>}/><Route path="/import" element={<ImportPage/>}/><Route path="/receipt" element={<ReceiptPage/>}/><Route path="/notifications" element={<Notifications/>}/><Route path="/settings" element={<Settings/>}/><Route path="*" element={<Navigate to="/"/>}/>
    </Routes></Shell>}/> : <Route path="*" element={<Navigate to="/login"/>}/>}
  </Routes>;
}
