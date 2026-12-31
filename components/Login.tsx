"use client";
import { useState } from "react";
import { supabase } from "@/lib/store";

/** Shown only when Supabase is configured and nobody is signed in. */
export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || busy) return;
    setBusy(true); setMsg("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) setMsg("That email and password did not match. Check them and try again.");
    setBusy(false);
  };

  return (
    <div className="wrap login">
      <form className="card" onSubmit={submit}>
        <div className="eyebrow">Ownair · Seznik global sourcing</div>
        <h1>Alibaba Products</h1>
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
