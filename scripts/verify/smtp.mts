/* Local SMTP check. Run: npm run check-smtp -- --send
   Verifies sign-in, and with --send sends one test email to the SMTP_FROM mailbox.
   Prints only status codes and the recipient domain — never a secret value. */
import nodemailer from "nodemailer";
import { fromAddress, isEmail, smtpProblems, smtpSecure, testMail } from "../../src/core/email";

const env = process.env;
const problems = smtpProblems(env);
if (problems.length) {
  console.log(`SMTP_CONFIG_MISSING ${problems.join(",")}`);
  process.exit(2);
}
const recipient = isEmail(fromAddress(env.SMTP_FROM)) ? fromAddress(env.SMTP_FROM) : env.SMTP_USER!.trim();
const domain = recipient.split("@")[1] ?? "unknown";
const secure = smtpSecure(env);
const transport = nodemailer.createTransport({
  host: env.SMTP_HOST!.trim(),
  port: Number(env.SMTP_PORT),
  secure,
  requireTLS: !secure,
  auth: { user: env.SMTP_USER!.trim(), pass: env.SMTP_PASS! },
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 20_000,
  pool: false,
});
try {
  await transport.verify();
  console.log(`SMTP_VERIFY_OK domain=${domain} tls=${secure ? "implicit" : "starttls"}`);
  if (process.argv.includes("--send")) {
    const mail = testMail(env.SITE_URL?.trim() || "http://localhost:3100", "the local SMTP check");
    const r = await transport.sendMail({ from: env.SMTP_FROM!.trim(), to: recipient, subject: mail.subject, text: mail.text, html: mail.html });
    const accepted = (r.accepted ?? []).length;
    const rejected = (r.rejected ?? []).length;
    if (!accepted || rejected) throw Object.assign(new Error("rejected"), { code: "SMTP_REJECTED" });
    console.log(`SMTP_SEND_OK domain=${domain} accepted=${accepted} rejected=${rejected}`);
  }
} catch (e) {
  const err = e as { code?: string; responseCode?: number; command?: string };
  console.log(`SMTP_FAIL code=${err.code ?? "unknown"} responseCode=${err.responseCode ?? "none"} command=${err.command ?? "none"} domain=${domain}`);
  process.exit(1);
} finally {
  transport.close();
}
