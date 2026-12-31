"use client";
import { useState } from "react";
import { ApiError, api } from "@/lib/api";

type Props = { email: string; mustChange: boolean; onClose: () => void; onChanged: () => void };

/** Change-password form, shown in the side drawer. */
export default function Account({ email, mustChange, onClose, onChanged }: Props) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (next.length < 10) { setMsg("Use at least 10 characters for the new password."); return; }
    if (next !== again) { setMsg("The two new passwords do not match."); return; }
    setBusy(true); setMsg("");
    try {
      await api.changePassword(current, next);
      onChanged();
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "";
      setMsg(
        code === "wrong" ? "The current password is not right."
        : code === "weak" ? "Choose a new password of at least 10 characters, different from the current one."
        : "Couldn't change the password. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="dhead">
        <div className="dtitle">
          <div>
            <div className="eyebrow">Your account</div>
            <h2 id="dtitle">Change password</h2>
            <div className="pref">{email}</div>
          </div>
          {!mustChange && <div className="dside"><button className="btn ghost" type="button" onClick={onClose}>Close</button></div>}
        </div>
      </div>
      <form className="dbody" onSubmit={submit}>
        {mustChange && <p className="banner">You are signed in with a temporary password. Set your own before you continue.</p>}
        <div className="dlg">
          <div><label htmlFor="pcur">Current password</label>
            <input className="field" id="pcur" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required /></div>
          <div><label htmlFor="pnew">New password (at least 10 characters)</label>
            <input className="field" id="pnew" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required /></div>
          <div><label htmlFor="pagain">New password again</label>
            <input className="field" id="pagain" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required /></div>
          <div className="dact"><button className="btn" type="submit" disabled={busy}>Save password</button><span className="note" role="alert">{msg}</span></div>
        </div>
      </form>
    </>
  );
}
