/* Shared DOM helpers: escaping, icons, toast, download, confirm dialog, small markup builders. */

const ESC_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function esc(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);
}

export function icon(name) {
  if (!/^[a-z-]+$/.test(String(name))) return "";
  return '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
}

export function pageHead({ eyebrow, title, lede, actions }) {
  return (
    '<header class="page-head"><div class="page-head-copy">' +
    (eyebrow ? '<p class="eyebrow">' + esc(eyebrow) + "</p>" : "") +
    '<h1 tabindex="-1">' + esc(title) + "</h1>" +
    (lede ? '<p class="lede">' + esc(lede) + "</p>" : "") +
    "</div>" +
    (actions ? '<div class="head-actions">' + actions + "</div>" : "") +
    "</header>"
  );
}

/* ---------- toasts ---------- */
export function toast(message, type = "info", ms) {
  const stack = document.getElementById("toasts");
  if (!stack) return;
  const el = document.createElement("div");
  el.className = "toast" + (type === "error" ? " is-error" : type === "success" ? " is-success" : "");
  el.setAttribute("role", type === "error" ? "alert" : "status");
  const ic = document.createElement("span");
  ic.innerHTML = icon(type === "error" ? "alert" : type === "success" ? "check" : "info");
  const copy = document.createElement("span");
  copy.textContent = String(message == null ? "" : message);
  el.append(ic, copy);
  stack.appendChild(el);
  while (stack.children.length > 3) stack.firstElementChild.remove();
  const life = ms || (type === "error" ? 6000 : 3600);
  setTimeout(() => {
    el.classList.add("is-leaving");
    setTimeout(() => el.remove(), 200);
  }, life);
}

/* ---------- field errors ---------- */
export function fieldError(input, message) {
  if (!input) return;
  input.setAttribute("aria-invalid", "true");
  const id = input.getAttribute("aria-describedby") || "";
  const err = id.split(/\s+/).map((x) => document.getElementById(x)).find((el) => el && el.classList.contains("field-error"));
  if (err) {
    err.textContent = message;
    err.hidden = false;
  }
}

export function clearFieldError(input) {
  if (!input) return;
  input.removeAttribute("aria-invalid");
  const id = input.getAttribute("aria-describedby") || "";
  const err = id.split(/\s+/).map((x) => document.getElementById(x)).find((el) => el && el.classList.contains("field-error"));
  if (err) {
    err.textContent = "";
    err.hidden = true;
  }
}

/* ---------- download ---------- */
export function download(filename, content, mime = "application/json") {
  const blob = new Blob([content], { type: mime + ";charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.hidden = true;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/* ---------- confirm dialog (native <dialog>, no alert/confirm) ---------- */
export function confirmDialog({ title, message, confirmLabel = "Confirm", cancelLabel = "Cancel", danger = false }) {
  const dlg = document.getElementById("confirm-dialog");
  if (!dlg || typeof dlg.showModal !== "function") return Promise.resolve(false);
  const titleEl = dlg.querySelector('[data-dialog-title]');
  const msgEl = dlg.querySelector('[data-dialog-message]');
  const okBtn = dlg.querySelector('[data-dialog-confirm]');
  const cancelBtn = dlg.querySelector('[data-dialog-cancel]');
  titleEl.textContent = title || "Are you sure?";
  msgEl.textContent = message || "";
  okBtn.textContent = confirmLabel;
  okBtn.className = "btn " + (danger ? "btn-danger" : "btn-primary");
  cancelBtn.textContent = cancelLabel;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      okBtn.removeEventListener("click", onOk);
      cancelBtn.removeEventListener("click", onCancel);
      dlg.removeEventListener("close", onClose);
      dlg.removeEventListener("click", onBackdrop);
      if (dlg.open) dlg.close();
      resolve(value);
    };
    const onOk = () => finish(true);
    const onCancel = () => finish(false);
    const onClose = () => finish(false);
    const onBackdrop = (e) => { if (e.target === dlg) finish(false); };
    okBtn.addEventListener("click", onOk);
    cancelBtn.addEventListener("click", onCancel);
    dlg.addEventListener("close", onClose);
    dlg.addEventListener("click", onBackdrop);
    dlg.showModal();
    cancelBtn.focus();
  });
}
