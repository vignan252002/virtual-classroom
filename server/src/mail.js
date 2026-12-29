// Sends email through Brevo (https://www.brevo.com). It uses a normal web request, because
// Render's free plan blocks the ports that other ways of sending email need.
export const mailReady = () => !!(process.env.BREVO_API_KEY && process.env.MAIL_FROM);

async function sendMail({ to, subject, text, html }) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY.trim(), "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Classroom", email: process.env.MAIL_FROM.trim() },
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const { code, message } = await res.json().catch(() => ({}));
    throw new Error(`${res.status} ${code || ""} ${message || ""}`.trim());
  }
}

const escape = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// True when the mail service accepted the invitation
export async function mailInvite({ to, link, admin, expiresAt }) {
  if (!mailReady()) return false;
  const until = expiresAt.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  const note = `The link is only for you. It works once, until ${until}.`;
  try {
    await sendMail({
      to,
      subject: "You are invited to teach on Classroom",
      text: `Hello,\n\n${admin} invited you to teach on Classroom. Open this link to choose a password and start:\n\n${link}\n\n${note}\nIf you did not expect this email, you can ignore it.`,
      html: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#22264b;max-width:480px">
<h1 style="font-size:24px">You are invited to teach</h1>
<p>${escape(admin)} invited you to teach on Classroom. Choose a password and you can start.</p>
<p style="margin:24px 0"><a href="${escape(link)}" style="background:#4b57ae;color:#ffffff;padding:14px 22px;border-radius:10px;text-decoration:none;font-weight:bold;display:inline-block">Open my classroom</a></p>
<p>${note}</p>
<p style="color:#5b6085;font-size:14px">If you did not expect this email, you can ignore it.</p>
</div>`,
    });
    return true;
  } catch (err) {
    console.error("Invitation email was not sent:", err.message);
    return false;
  }
}
