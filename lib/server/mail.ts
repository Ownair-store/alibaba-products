/** Outgoing email through the mailbox set in the SMTP_* environment variables. */
import nodemailer from "nodemailer";

export const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i;

type MailEnv = { host: string; port: number; user: string; pass: string; from: string; replyTo?: string };

function env(): MailEnv | null {
  const host = process.env.SMTP_HOST, user = process.env.SMTP_USER, pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;
  const port = Number(process.env.SMTP_PORT) || 465;
  return { host, port, user, pass, from: process.env.MAIL_FROM || user, replyTo: process.env.MAIL_REPLY_TO || undefined };
}

/** True when a mailbox is configured, so the site can show the Send button as usable. */
export const mailReady = () => env() !== null;

export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  const e = env();
  if (!e) throw new Error("mail_not_configured");
  const transport = nodemailer.createTransport({
    host: e.host, port: e.port, secure: e.port === 465,
    auth: { user: e.user, pass: e.pass },
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
    // Local test servers have no certificate; every real mailbox is verified.
    tls: process.env.SMTP_INSECURE_TEST === "1" && e.host === "127.0.0.1" ? { rejectUnauthorized: false } : undefined,
    ignoreTLS: process.env.SMTP_INSECURE_TEST === "1" && e.host === "127.0.0.1",
  });
  await transport.sendMail({ from: e.from, to, replyTo: e.replyTo, subject: subject.replace(/[\r\n]+/g, " ").slice(0, 200), text });
}
