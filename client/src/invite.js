// Links teachers share: <website>/#class=<class id>&code=<subject code>
// Everything sits after the #, which browsers do not send to web servers, so codes stay out of logs.

export function classLink(classId, code) {
  const invite = new URLSearchParams({ class: classId, ...(code ? { code } : {}) });
  return `${window.location.origin}${import.meta.env.BASE_URL}#${invite}`;
}

// The invite in the address, or null
export function readInvite(hash) {
  const invite = new URLSearchParams(hash.slice(1));
  const classId = invite.get("class") || "";
  return /^[a-f0-9]{24}$/i.test(classId) ? { classId, code: invite.get("code") || "" } : null;
}
