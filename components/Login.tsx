"use client";
import { useState } from "react";
import { ApiError, api } from "@/lib/api";

export default function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setMsg("");
    try {
      await api.login(email.trim(), password);
      setPassword("");
      onDone();
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "";
      setMsg(
        code === "locked" ? "Too many wrong attempts. Wait 15 minutes and try again."
        : code === "invalid" ? "That email and password did not match. Check them and try again."
        : "Couldn't sign in. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="wrap login">
      <form className="card" onSubmit={submit}>
        <div className="eyebrow">Ownair · Seznik global sourcing</div>
        <h1>Alibaba Aur 40 Products</h1>
        <p>Sign in to see the product list.</p>
        <div className="dlg">
          <div><label htmlFor="lemail">Email</label>
            <input className="field" id="lemail" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
          <div><label htmlFor="lpass">Password</label>
            <input className="field" id="lpass" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
          <div className="dact"><button className="btn" type="submit" disabled={busy}>Sign in</button><span className="note" role="alert">{msg}</span></div>
        </div>
      </form>
    </div>
  );
}
