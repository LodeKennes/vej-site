"use strict";
// Motion kit: the site's shared transitions (site/MOTION.md). Every helper does nothing under reduced motion or
// without the Web Animations API, so content always arrives; motion only shows how it got there.
const motion = (() => {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  reduced.addEventListener("change", () => {
    if (reduced.matches) document.getAnimations?.().forEach((animation) => animation.cancel());
  });
  const on = () => !reduced.matches && typeof Element.prototype.animate === "function";
  const settle = "cubic-bezier(0.16, 1, 0.3, 1)";
  const leave = "cubic-bezier(0.4, 0, 1, 1)";
  const rect = (el) => ({ left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight });
  const px = (r) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  // A selection that slides between items: it stretches across both, then settles on the new one.
  function selection(container, className) {
    const el = document.createElement("span");
    el.className = className;
    el.setAttribute("aria-hidden", "true");
    container.prepend(el);
    let running = null;
    const move = (target) => {
      const to = rect(target);
      const from = el.style.width ? rect(el) : null;
      running?.cancel();
      running = null;
      Object.assign(el.style, px(to));
      if (!on() || !from || (from.left === to.left && from.top === to.top && from.width === to.width)) return;
      const left = Math.min(from.left, to.left);
      const top = Math.min(from.top, to.top);
      const span = {
        left,
        top,
        width: Math.max(from.left + from.width, to.left + to.width) - left,
        height: Math.max(from.top + from.height, to.top + to.height) - top,
      };
      running = el.animate(
        [{ ...px(from), easing: "cubic-bezier(0.5, 0, 0.6, 1)" }, { ...px(span), offset: 0.38, easing: settle }, px(to)],
        { duration: 560 },
      );
    };
    if ("ResizeObserver" in window) new ResizeObserver(() => container.dataset.selected && move(container.querySelector(container.dataset.selected))).observe(container);
    return { el, move };
  }
  // Items rise into place in turn, in the direction of travel (1 down the page, -1 up).
  const rise = (items, { dir = 1, delay = 0, step = 60, distance = 16, duration = 480 } = {}) =>
    on()
      ? [...items].map((item, i) =>
          item.animate([{ opacity: 0, transform: `translateY(${distance * dir}px)` }, { opacity: 1, transform: "none" }], {
            duration,
            delay: delay + i * step,
            easing: settle,
            fill: "both",
          }),
        )
      : [];
  // Items drift away before they are replaced.
  const drift = (items, { dir = 1, duration = 150, distance = 10 } = {}) =>
    on()
      ? [...items].map((item) =>
          item.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateY(${-distance * dir}px)` }], {
            duration,
            easing: leave,
            fill: "both",
          }),
        )
      : [];
  // A short confirmation pop for buttons and status text.
  const pop = (el) =>
    on() && el.animate([{ transform: "scale(0.92)", opacity: 0.6 }, { transform: "scale(1.04)", opacity: 1, offset: 0.6 }, { transform: "none" }], { duration: 360, easing: settle });
  const done = (animations) => Promise.allSettled(animations.map((animation) => animation.finished));
  return { on, settle, leave, rect, px, selection, rise, drift, pop, done };
})();
const FLIGHT_STATE = "The customer wants to change a booked flight. Fare rules are missing.";
const INVOICE_STATE = "Invoice 2026-0412\nDate: 3 October 2026\nTotal due: €1,240.50";

const examples = {
  choice: {
    question: "What should happen next?",
    state: FLIGHT_STATE,
    rows: [
      ["Ask for fare rules", 0.62],
      ["Quote a change fee", 0.21],
      ["Rebook the flight", 0.17],
    ],
  },
  noul: {
    question: "Are the fare rules available?",
    state: FLIGHT_STATE,
    rows: [
      ["True", 0.08],
      ["False", 0.92],
    ],
  },
  score: {
    question: "How complete is the information for rebooking?",
    state: FLIGHT_STATE,
    rows: [
      ["0 · Incomplete", 0.7],
      ["1 · Partially complete", 0.25],
      ["2 · Complete", 0.05],
    ],
    showExpectation: true,
  },
  extraction: {
    question: "Extract fields from this document.",
    state: INVOICE_STATE,
    fields: [
      { name: "invoice_number", type: "text", value: '"2026-0412"', span: "span [8, 17)" },
      { name: "invoice_date", type: "date", value: '"2026-10-03"', span: "span [24, 38)" },
      { name: "total", type: "number", value: "1240.5", span: "span [51, 59)" },
      { name: "po_number", type: "text · missing", value: "null", isNull: true, span: "missing" },
    ],
  },
};
const tabs = [...document.querySelectorAll('[role="tab"]')].filter((tab) => !tab.closest("[data-tour]"));
const tabSelection = tabs.length ? motion.selection(tabs[0].parentElement, "tabs-selection") : null;
let shownPanel = null;
// Bars grow from zero and their values count up, so each example reads as a fresh answer.
function playResults(panel, delay = 0) {
  if (!motion.on()) return;
  panel.querySelectorAll(".track span").forEach((bar, i) =>
    bar.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 700, delay: delay + 120 + i * 90, easing: motion.settle, fill: "backwards" }),
  );
  panel.querySelectorAll(".result .value").forEach((value, i) => {
    const target = Number(value.textContent);
    if (!Number.isFinite(target)) return;
    const start = performance.now() + delay + 120 + i * 90;
    const tick = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / 700));
      value.textContent = (target * (1 - (1 - t) ** 3)).toFixed(2);
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
function handOver(from, to, dir) {
  if (!motion.on() || !from || from === to) return;
  from.classList.add("is-leaving");
  // Only what changes moves: a state shared by both examples stays still.
  const sameState = from.querySelector(".state-text")?.textContent === to.querySelector(".state-text")?.textContent;
  const parts = (panel) =>
    panel.querySelectorAll(`${sameState ? "" : ".state, "}.question, .example-results > *, .expectation:not([hidden])`);
  motion.done(motion.drift(parts(from), { dir })).then(() => from.classList.remove("is-leaving"));
  motion.rise(parts(to), { dir, delay: 120, step: 55 });
  playResults(to, 160);
}
function selectTab(tab) {
  const before = shownPanel;
  const dir = before ? Math.sign(tabs.indexOf(tab) - tabs.findIndex((item) => item.getAttribute("aria-controls") === before.id)) || 1 : 1;
  tabSelection?.move(tab);
  tab.parentElement.dataset.selected = `#${tab.id}`;
  tabs.forEach((item) => {
    const selected = item === tab;
    item.setAttribute("aria-selected", String(selected));
    item.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(item.getAttribute("aria-controls"));
    panel.setAttribute("aria-hidden", String(!selected));
    panel.inert = !selected;
    panel.tabIndex = selected ? 0 : -1;
    if (selected) shownPanel = panel;
  });
  handOver(before, shownPanel, dir);
}

function renderExample(example, panel) {
  panel.querySelector(".state-text").textContent = example.state;
  panel.querySelector(".question").textContent = example.question;
  const results = panel.querySelector(".example-results");
  results.replaceChildren();

  if (example.fields) {
    for (const field of example.fields) {
      const row = document.createElement("div");
      row.className = `field-item${field.isNull ? " field-missing" : ""}`;

      const head = document.createElement("div");
      head.className = "field-head";
      const key = document.createElement("span");
      key.className = "field-key";
      const name = document.createElement("span");
      name.className = "field-name";
      name.textContent = field.name;
      key.append(name);
      const type = document.createElement("span");
      type.className = "field-type micro";
      type.textContent = field.type;
      head.append(key, type);

      const body = document.createElement("div");
      body.className = "field-body";
      const val = document.createElement("span");
      val.className = `field-val${field.isNull ? " null" : ""}`;
      val.textContent = field.value;
      const span = document.createElement("span");
      span.className = "field-span micro";
      span.textContent = field.span;
      body.append(val, span);

      row.append(head, body);
      results.append(row);
    }
  } else if (example.rows) {
    for (const [name, value] of example.rows) {
      const row = document.createElement("div");
      row.className = "result";
      const line = document.createElement("div");
      line.className = "result-line";
      const label = document.createElement("span");
      label.textContent = name;
      const probability = document.createElement("span");
      probability.className = "value";
      probability.textContent = value.toFixed(2);
      line.append(label, probability);
      const track = document.createElement("div");
      track.className = "track";
      track.setAttribute("aria-hidden", "true");
      const bar = document.createElement("span");
      bar.style.setProperty("--width", `${value * 100}%`);
      track.append(bar);
      row.append(line, track);
      results.append(row);
    }
  }

  const expectation = panel.querySelector(".expectation");
  if (example.showExpectation && example.rows) {
    const expectedPosition = example.rows.reduce(
      (sum, row, index) => sum + index * row[1],
      0,
    );
    expectation.textContent = `Expected position: ${expectedPosition.toFixed(2)} on a 0–${example.rows.length - 1} scale. Computed in code.`;
    expectation.hidden = false;
  } else {
    expectation.textContent = "";
    expectation.hidden = true;
  }
}
tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (event) => {
    let next;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    if (event.key === "ArrowLeft")
      next = (index + tabs.length - 1) % tabs.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = tabs.length - 1;
    if (next !== undefined) {
      event.preventDefault();
      tabs[next].focus();
      selectTab(tabs[next]);
    }
  });
});
if (tabs.length) {
  const initialPanel = document.getElementById("decision-panel");
  const template = initialPanel.cloneNode(true);
  tabs.forEach((tab, index) => {
    const panel = index === 0 ? initialPanel : template.cloneNode(true);
    if (index > 0) {
      panel.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
    }
    panel.id = `decision-panel-${tab.dataset.kind}`;
    panel.setAttribute("aria-labelledby", tab.id);
    tab.setAttribute("aria-controls", panel.id);
    renderExample(examples[tab.dataset.kind], panel);
    initialPanel.parentElement.append(panel);
  });
  selectTab(tabs[0]);
  tabs[0].parentElement.classList.add("tabs-ready");
  // The first example plays its answer once it comes into view.
  if ("IntersectionObserver" in window) {
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      seen.disconnect();
      playResults(shownPanel);
    }, { threshold: 0.4 });
    seen.observe(initialPanel.parentElement);
  }
}
document.querySelectorAll("[data-copy]").forEach((button) => {
  button.hidden = false;
  button.addEventListener("click", async () => {
    const text = document.getElementById(button.dataset.copy).textContent;
    const label = button.closest(".try-prompt") ? "Request" : "Checksum";
    const status = button.closest(".try-prompt")?.querySelector('[role="status"]') || document.getElementById("copy-status");
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = label + " copied.";
      button.textContent = "Copied";
      motion.pop(button);
    } catch {
      status.textContent =
        `Clipboard unavailable. Select and copy the ${label.toLowerCase()} text.`;
    }
  });
});

// Signup forms: save only after the server confirms a database write.
(() => {
  const SITE_KEY = "0x4AAAAAAFUX432RgVYn0q-y";
  const ENDPOINT = "https://forms.itsvej.com/submit";
  let challengePromise;
  function loadChallenge() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    if (challengePromise) return challengePromise;
    challengePromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      const fail = () => {
        clearTimeout(timer);
        script.remove();
        challengePromise = null;
        reject(new Error("Browser check unavailable"));
      };
      const timer = setTimeout(fail, 15000);
      script.onerror = fail;
      script.onload = () => { clearTimeout(timer); resolve(window.turnstile); };
      document.head.append(script);
    });
    return challengePromise;
  }
  document.querySelectorAll("[data-signup-form]").forEach((form) => {
    const button = form.querySelector('button[type="submit"]');
    const retry = form.querySelector("[data-retry]");
    const feedback = form.querySelector(".form-feedback");
    if (feedback && "MutationObserver" in window)
      new MutationObserver(() => feedback.textContent.trim() && motion.rise([feedback], { distance: 8, duration: 360 })).observe(feedback, { childList: true, characterData: true, subtree: true });
    const container = form.querySelector("[data-turnstile]");
    const label = button.textContent;
    let token = "";
    let widget;
    let submitting = false;
    function showChallenge() { container.classList.add("is-interactive"); }
    function hideChallenge() { container.classList.remove("is-interactive"); }
    function checkFailed(message) {
      token = "";
      button.disabled = true;
      retry.hidden = false;
      showChallenge();
      if (!submitting && form.dataset.state !== "success") { feedback.textContent = message; form.dataset.state = "error"; }
    }
    async function prepare() {
      retry.hidden = true;
      hideChallenge();
      if (!submitting && form.dataset.state !== "success") { feedback.textContent = ""; form.dataset.state = "checking"; }
      try {
        const challenge = await loadChallenge();
        if (widget !== undefined) { challenge.reset(widget); return; }
        widget = challenge.render(container, {
          sitekey: SITE_KEY, action: form.dataset.kind,
          // Managed widget: no box unless Cloudflare requires a click. Size applies only then.
          size: form.clientWidth >= 300 ? "flexible" : "compact", appearance: "interaction-only",
          "before-interactive-callback": showChallenge,
          callback: (value) => {
            token = value;
            button.disabled = submitting;
            retry.hidden = true;
            hideChallenge();
            if (form.dataset.state === "checking") { feedback.textContent = ""; form.dataset.state = "idle"; }
          },
          "expired-callback": () => checkFailed("The browser check expired. Please retry it."),
          "error-callback": () => checkFailed("The browser check failed. Please retry it or email hello@itsvej.com."),
          "timeout-callback": () => checkFailed("The browser check timed out. Please retry it."),
        });
      } catch {
        checkFailed("The form could not load. Please retry the browser check or email hello@itsvej.com.");
      }
    }
    retry.addEventListener("click", prepare);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (submitting || !form.reportValidity()) return;
      if (!token) { checkFailed("Complete the browser check, then try again."); return; }
      const fields = new FormData(form);
      const data = {
        kind: form.dataset.kind, email: fields.get("email"), name: fields.get("name") || "",
        company: fields.get("company") || "", website: fields.get("website") || "",
        consent: fields.get("consent") === "on", token,
      };
      // Only the contact form has a message. Other forms must not send one.
      const message = fields.get("message");
      if (typeof message === "string") data.message = message;
      const controls = [...form.querySelectorAll("input, textarea, button")];
      submitting = true;
      controls.forEach(control => { control.disabled = true; });
      form.setAttribute("aria-busy", "true");
      form.dataset.state = "submitting";
      button.textContent = "Sending…";
      feedback.textContent = form.dataset.kind === "contact" ? "Saving your message." : "Saving your request.";
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      let failure;
      try {
        const response = await fetch(ENDPOINT, {
          method: "POST", headers: { "Content-Type": "application/json" }, credentials: "omit",
          body: JSON.stringify(data), signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok || result.ok !== true) {
          failure = typeof result.message === "string" ? result.message : null;
          throw new Error("Not saved");
        }
        form.reset();
        form.dataset.state = "success";
        feedback.textContent = {
          pea_access: "Pea access request saved. We will review it and contact you.",
          pepper_waitlist: "You are on the Pepper waitlist.",
          pumpkin_waitlist: "You are on the Pumpkin waitlist.",
          newsletter: "You are subscribed to Vej updates.",
          contact: "Your message is saved. We will reply by email.",
        }[form.dataset.kind];
      } catch {
        form.dataset.state = "error";
        feedback.textContent = failure || "We could not save the form. Your details are still here. Please try again.";
      } finally {
        clearTimeout(timer);
        submitting = false;
        controls.forEach(control => { control.disabled = false; });
        form.removeAttribute("aria-busy");
        button.textContent = label;
        token = "";
        button.disabled = true;
        hideChallenge();
        if (widget !== undefined) window.turnstile.reset(widget);
      }
    });
    // Cancel native submission before the browser check can enable this button.
    prepare();
  });
})();

// Disclosures: every <details> opens and closes with motion. Inline content grows in height and fades up; a dropdown
// menu (positioned content) drops down from its trigger. Escape and outside clicks still close at once.
document.querySelectorAll("details").forEach((details) => {
  const summary = details.querySelector(":scope > summary");
  if (!summary) return;
  const content = () => [...details.children].filter((child) => child !== summary);
  const isMenu = () => content().some((child) => getComputedStyle(child).position === "absolute");
  let running = [];
  const stop = () => {
    running.forEach((animation) => animation.cancel());
    running = [];
    details.style.removeProperty("height");
    details.style.removeProperty("overflow");
  };
  summary.addEventListener("click", (event) => {
    if (!motion.on()) return;
    event.preventDefault();
    const opening = !details.open || details.dataset.closing === "true";
    stop();
    delete details.dataset.closing;
    if (isMenu()) {
      const menu = content();
      if (opening) {
        details.open = true;
        running = menu.map((el) => el.animate([{ opacity: 0, transform: "translateY(-8px) scale(0.98)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: motion.settle }));
      } else {
        details.dataset.closing = "true";
        running = menu.map((el) => el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-6px) scale(0.98)" }], { duration: 140, easing: motion.leave, fill: "forwards" }));
        motion.done(running).then(() => {
          if (details.dataset.closing !== "true") return;
          delete details.dataset.closing;
          details.open = false;
          stop();
        });
      }
      return;
    }
    const start = details.offsetHeight;
    const cs = getComputedStyle(details);
    const closed = summary.offsetHeight + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
    details.style.overflow = "hidden";
    if (opening) {
      details.open = true;
      const end = details.offsetHeight;
      running = [details.animate([{ height: `${start}px` }, { height: `${end}px` }], { duration: 420, easing: motion.settle }), ...motion.rise(content(), { delay: 60, distance: 10, duration: 420 })];
      motion.done(running.slice(0, 1)).then(() => details.style.removeProperty("overflow"));
    } else {
      details.dataset.closing = "true";
      running = [details.animate([{ height: `${start}px` }, { height: `${closed}px` }], { duration: 300, easing: motion.leave, fill: "forwards" }), ...motion.drift(content(), { duration: 160, distance: 6 })];
      motion.done(running).then(() => {
        if (details.dataset.closing !== "true") return;
        delete details.dataset.closing;
        details.open = false;
        stop();
      });
    }
  });
});

// Keep the dropdowns keyboard friendly without changing their link-based navigation: Escape and an outside click close
// them, and so does choosing a download.
document.querySelectorAll(".download-menu").forEach((dropdown) => {
  dropdown.querySelectorAll(".download-options a").forEach((link) =>
    link.addEventListener("click", () => {
      dropdown.open = false;
      dropdown.querySelector("summary").focus();
    }),
  );
});
document.querySelectorAll(".evaluation-switcher details, .download-menu").forEach((dropdown) => {
  dropdown.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && dropdown.open) {
      dropdown.open = false;
      dropdown.querySelector("summary").focus();
    }
  });
  document.addEventListener("click", (event) => {
    if (!dropdown.contains(event.target)) dropdown.open = false;
  });
});

// Use cases: switch between the step-by-step view and the code, and reveal example steps.
(() => {
  const main = document.querySelector("main");
  const bar = document.querySelector(".view-bar");
  if (!bar) return;
  const buttons = bar.querySelectorAll("button[data-view]");
  const toggle = bar.querySelector(".view-toggle");
  const pill = toggle ? motion.selection(toggle, "view-selection") : null;
  function setView(view) {
    if (view === "code") main.dataset.view = "code";
    else delete main.dataset.view;
    buttons.forEach((button) => {
      const pressed = button.dataset.view === (view || "story");
      button.setAttribute("aria-pressed", String(pressed));
      if (pressed && toggle) {
        toggle.dataset.selected = `button[data-view="${button.dataset.view}"]`;
        pill?.move(button);
      }
    });
  }
  buttons.forEach((button) => button.addEventListener("click", () => {
    // Keep the section that the reader is in at the same screen position.
    const anchor = [...document.querySelectorAll("details[open] .api")].find((api) => api.getBoundingClientRect().bottom > window.innerHeight / 2);
    const before = anchor?.getBoundingClientRect().top;
    setView(button.dataset.view);
    if (anchor) window.scrollBy({ top: anchor.getBoundingClientRect().top - before, behavior: "instant" });
    // The view that just appeared rises in where the reader is looking.
    const shown = [...document.querySelectorAll(button.dataset.view === "code" ? ".code-view" : ".story-view")].filter((view) => {
      const r = view.getBoundingClientRect();
      return r.bottom > 0 && r.top < window.innerHeight;
    });
    motion.rise(shown, { distance: 12, duration: 420 });
    const url = new URL(location.href);
    if (button.dataset.view === "code") url.searchParams.set("view", "code");
    else url.searchParams.delete("view");
    history.replaceState(history.state, "", url);
  }));
  bar.hidden = false;
  setView(new URLSearchParams(location.search).get("view"));
  toggle?.classList.add("view-toggle-ready");

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!("IntersectionObserver" in window) || reducedMotion.matches) return;
  const observer = new IntersectionObserver((entries) => {
    let order = 0;
    entries.forEach((entry) => {
      // Hide a step only after the observer reports it, so steps never stay hidden.
      if (!entry.isIntersecting) return entry.target.classList.add("armed");
      observer.unobserve(entry.target);
      entry.target.style.setProperty("--order", order++);
      entry.target.classList.add("shown");
    });
  }, { threshold: 0.1 });
  const steps = document.querySelectorAll(".story li");
  steps.forEach((step) => observer.observe(step));
  document.querySelectorAll(".story-replay").forEach((replay) => {
    replay.hidden = false;
    replay.addEventListener("click", () => replay.parentElement.querySelectorAll(".story li").forEach((step, index) => {
      step.classList.remove("shown");
      step.classList.add("armed");
      void step.offsetWidth; // Restart the transition.
      step.style.setProperty("--order", index);
      step.classList.add("shown");
    }));
  });
  reducedMotion.addEventListener("change", () => {
    observer.disconnect();
    steps.forEach((step) => step.classList.remove("armed"));
  });
})();

// Sprouts: the garden routines and the cast's colours, ported from ItsVej/Sprouts
// (apps/web/src/garden-routine.ts, garden-gait.ts and packages/ui/src/avatars/tint.ts).
(() => {
  if (typeof document.querySelector !== "function") return;
  const garden = document.querySelector("[data-garden]");
  const cast = document.querySelector("[data-cast]");
  if (!garden && !cast) return;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // [own colour name, body anchor, body hues, colours to keep, five more tints as [name, h, s, l]]
  const TINTS = {
    carrot: ["Orange", "#d9772b", [27], [], [["Red", 358, 0.8, 0.48], ["Pink", 335, 0.7, 0.68], ["Lemon", 52, 0.95, 0.56], ["Blue", 212, 0.85, 0.55], ["Purple", 278, 0.55, 0.42]]],
    tomato: ["Red", "#d4472f", [8], [], [["Yellow", 48, 0.92, 0.55], ["Orange", 27, 0.92, 0.55], ["Lime", 95, 0.55, 0.48], ["Pink", 335, 0.7, 0.68], ["Purple", 280, 0.5, 0.4]]],
    potato: ["Brown", "#b99465", [33], [], [["Red", 350, 0.62, 0.46], ["Purple", 275, 0.45, 0.38], ["Gold", 46, 0.8, 0.58], ["Pale", 48, 0.35, 0.78], ["Blue", 215, 0.5, 0.5]]],
    corn: ["Yellow", "#e4b64a", [43], [], [["Pink", 335, 0.65, 0.72], ["Purple", 275, 0.45, 0.36], ["Blue", 212, 0.6, 0.5], ["Red", 355, 0.7, 0.45], ["Orange", 24, 0.85, 0.52]]],
    eggplant: ["Purple", "#5b3a6e", [280], [], [["Red", 355, 0.7, 0.42], ["Green", 135, 0.42, 0.36], ["Blue", 222, 0.6, 0.42], ["Pink", 325, 0.6, 0.64], ["Orange", 28, 0.85, 0.52]]],
    cucumber: ["Green", "#3f7a4a", [133], [], [["Lemon", 52, 0.85, 0.56], ["Pink", 335, 0.55, 0.7], ["Blue", 210, 0.7, 0.5], ["Purple", 280, 0.5, 0.42], ["Orange", 27, 0.85, 0.52]]],
    "bell-pepper": ["Red", "#b5332b", [3], [], [["Yellow", 50, 0.95, 0.55], ["Orange", 28, 0.95, 0.52], ["Green", 110, 0.55, 0.38], ["Purple", 282, 0.5, 0.4], ["Pink", 335, 0.7, 0.7]]],
    onion: ["Brown", "#c9a46a", [37], [], [["Red", 342, 0.55, 0.42], ["Green", 110, 0.45, 0.5], ["Purple", 275, 0.45, 0.45], ["Gold", 46, 0.9, 0.56], ["Pink", 332, 0.6, 0.72]]],
    garlic: ["Cream", "#e9e0cf", [40, 275], [], [["Purple", 280, 0.4, 0.55], ["Pink", 340, 0.6, 0.75], ["Black", 30, 0.12, 0.24], ["Gold", 46, 0.85, 0.62], ["Blue", 210, 0.5, 0.65]]],
    "leafy-green": ["Green", "#3e7d52", [140, 105], [], [["Red", 352, 0.55, 0.42], ["Lime", 78, 0.65, 0.5], ["Teal", 190, 0.5, 0.4], ["Purple", 280, 0.45, 0.42], ["Yellow", 50, 0.85, 0.52]]],
    broccoli: ["Green", "#3e7d52", [118, 140], [], [["Purple", 280, 0.45, 0.42], ["Yellow", 52, 0.75, 0.52], ["Orange", 27, 0.85, 0.52], ["Pink", 335, 0.55, 0.68], ["Blue", 210, 0.55, 0.45]]],
    "sweet-potato": ["Rust", "#9e4f3f", [8], [], [["Purple", 278, 0.45, 0.4], ["Orange", 27, 0.9, 0.5], ["Blue", 210, 0.55, 0.5], ["Yellow", 46, 0.85, 0.55], ["Pink", 335, 0.55, 0.6]]],
    ginger: ["Tan", "#d2b08a", [32, 45], [], [["Yellow", 48, 0.95, 0.55], ["Pink", 350, 0.6, 0.65], ["Blue", 210, 0.45, 0.6], ["Green", 110, 0.45, 0.55], ["Purple", 275, 0.35, 0.58]]],
    mushroom: ["Brown", "#b88e6c", [28], ["#d9cdb5", "#d6c9af", "#b5a68a"], [["Red", 355, 0.75, 0.5], ["Blue", 210, 0.7, 0.55], ["Purple", 275, 0.5, 0.5], ["Pink", 335, 0.6, 0.7], ["Yellow", 50, 0.9, 0.58]]],
    radish: ["Pink", "#c83b6c", [340], [], [["Orange", 27, 0.9, 0.55], ["Purple", 275, 0.5, 0.45], ["Yellow", 50, 0.9, 0.58], ["Blue", 215, 0.65, 0.5], ["Red", 2, 0.8, 0.5]]],
  };
  const INK = "#2b2a22";
  const CREAM = "#f3ecdc";
  const FIXED = new Set([CREAM, INK, "#ffffff"]);
  const HEX = /^#[0-9a-f]{6}$/i;
  function toHsl(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    if (d === 0) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  }
  function hsl(h, s, l) {
    const hue = ((h % 360) + 360) % 360;
    const sat = Math.min(1, Math.max(0, s));
    const light = Math.min(0.97, Math.max(0.07, l));
    const a = sat * Math.min(light, 1 - light);
    const channel = (n) => {
      const k = (n + hue / 30) % 12;
      const v = light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return Math.round(v * 255).toString(16).padStart(2, "0");
    };
    return `#${channel(0)}${channel(8)}${channel(4)}`;
  }
  const wrap = (degrees) => ((degrees + 540) % 360) - 180;
  function tintColour(icon, tint, colour) {
    const [, anchor, family, keep, tints] = TINTS[icon];
    const target = tint > 0 ? tints[tint - 1] : undefined;
    const hex = colour.toLowerCase();
    if (!target || FIXED.has(hex) || keep.includes(hex)) return colour;
    const [h, s, l] = toHsl(hex);
    if (s < 0.08 || !family.some((f) => Math.abs(wrap(h - f)) <= 30)) return colour;
    const [hf, sf, lf] = toHsl(anchor);
    const ratio = Math.min(1.5, Math.max(0.5, s / Math.max(sf, 0.05)));
    return hsl(target[1] + wrap(h - hf) * 0.25, target[2] * ratio, target[3] + (l - lf) * 0.9);
  }
  const swatch = (icon, tint) => {
    const [, anchor, , , tints] = TINTS[icon];
    const t = tint > 0 ? tints[tint - 1] : undefined;
    return t ? hsl(t[1], t[2], t[3]) : anchor;
  };
  const colourName = (icon, tint) => (tint > 0 ? TINTS[icon][4][tint - 1][0] : TINTS[icon][0]);

  function wear(svg, icon, tint) {
    svg.querySelectorAll("[fill], [stroke]").forEach((element) => {
      for (const name of ["fill", "stroke"]) {
        const key = `own${name}`;
        if (element.dataset[key] === undefined) element.dataset[key] = element.getAttribute(name) || "";
        const own = element.dataset[key];
        if (HEX.test(own)) element.setAttribute(name, tintColour(icon, tint, own));
      }
    });
    // Faces on a dark skin need cream eye whites and cream lines; light skins use ink.
    const whites = svg.querySelectorAll(".rig-white");
    const ownDark = whites[0]?.dataset.ownfill === CREAM;
    const t = tint > 0 ? TINTS[icon][4][tint - 1] : undefined;
    const dark = t ? t[3] < 0.5 : ownDark;
    whites.forEach((white) => white.setAttribute("fill", dark ? CREAM : "none"));
    svg.querySelectorAll(".rig-shut, .rig-mouth").forEach((line) => line.setAttribute("stroke", dark ? CREAM : INK));
  }

  if (cast) {
    const status = document.querySelector("[data-cast-status]");
    document.querySelector(".cast-hint")?.removeAttribute("hidden");
    // The cast opens on one row; the rest are one tap away.
    const more = document.querySelector(".cast-more");
    if (more) {
      cast.classList.add("cast-collapsed");
      more.hidden = false;
      more.addEventListener("click", () => {
        const hidden = [...cast.children].filter((li) => li.offsetParent === null);
        const first = hidden[0];
        cast.classList.remove("cast-collapsed");
        motion.rise(hidden, { step: 45, distance: 18, duration: 520 });
        more.setAttribute("aria-expanded", "true");
        more.hidden = true;
        first?.querySelector(".cast-card")?.focus();
      });
    }
    cast.querySelectorAll(".cast-card").forEach((card) => {
      const icon = card.dataset.icon;
      if (!TINTS[icon]) return;
      const dots = card.querySelector(".cast-swatches");
      for (let tint = 0; tint < 6; tint++) {
        const dot = document.createElement("i");
        dot.style.setProperty("--swatch", swatch(icon, tint));
        if (tint === 0) dot.dataset.on = "";
        dots.append(dot);
      }
      card.addEventListener("click", () => {
        const tint = (Number(card.dataset.tint) + 1) % 6;
        const svg = card.querySelector(".garden-rig");
        card.dataset.tint = String(tint);
        wear(svg, icon, tint);
        card.querySelector(".cast-colour").textContent = colourName(icon, tint);
        [...dots.children].forEach((dot, i) => dot.toggleAttribute("data-on", i === tint));
        if (status) status.textContent = `${card.querySelector(".cast-name").textContent}, ${colourName(icon, tint).toLowerCase()}.`;
        if (!reducedMotion.matches && svg.animate) {
          svg.animate(
            [{ transform: "translateY(0)" }, { transform: "translateY(-9%) scale(1.04, 0.97)" }, { transform: "translateY(0)" }],
            { duration: 420, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" },
          );
        }
      });
    });
    // Cards below the fold rise in one after another; anything already on screen stays put.
    if ("IntersectionObserver" in window && !reducedMotion.matches) {
      const cards = [...cast.children];
      const observer = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        cards.forEach((card, i) => card.animate?.(
          [{ opacity: 0, transform: "translateY(16px) scale(0.94)" }, { opacity: 1, transform: "none" }],
          { duration: 420, delay: i * 45, fill: "backwards", easing: "cubic-bezier(0.34, 1.4, 0.64, 1)" },
        ));
      }, { threshold: 0.08 });
      if (cast.getBoundingClientRect().top >= window.innerHeight) observer.observe(cast);
    }
  }

  if (!garden) return;
  // The walk cycle covers this many rig units (the 120-unit-wide character) per second without sliding.
  const GAIT_SPEED = (2 * 10) / (0.58 * 0.6);
  function beats(routine, index, first) {
    if (routine === "stand") return [{ motion: "idle", to: 0 }];
    if (routine === "work") {
      return [
        { motion: "tend", seconds: 5.5, to: 1 },
        { motion: "walk", to: -1 },
        { motion: "idle", seconds: 1.2, to: -1 },
        { motion: "walk", to: 1 },
      ];
    }
    const side = index % 2 ? -1 : 1;
    return [
      { motion: "nap", seconds: first ? 2.5 + index * 3 : 10, to: 0 },
      { motion: "walk", to: 0.9 * side },
      { motion: "idle", seconds: 1.8, to: 0.9 * side },
      { motion: "walk", to: -0.7 * side },
      { motion: "idle", seconds: 2.4, to: -0.7 * side },
      { motion: "walk", to: 0 },
    ];
  }
  function routineStep(routine, index, count) {
    const cycle = beats(routine, index, count === 0);
    const beat = (n) => cycle[((n % cycle.length) + cycle.length) % cycle.length];
    const current = beat(count);
    const to = current.to ?? 0;
    const from = current.motion === "walk" ? (beat(count - 1).to ?? 0) : to;
    // A pause keeps the direction of the walk that led to it; sitting and watering face the bench and plot.
    const heading = current.motion === "idle" ? beat(count - 1) : current;
    const headingFrom = heading === current ? from : (beat(count - 2).to ?? 0);
    const facing = heading.motion === "walk" && (heading.to ?? 0) < headingFrom ? "left" : "right";
    return { motion: current.motion, seconds: current.seconds, from, to, facing };
  }

  const pause = garden.querySelector(".garden-pause");
  const running = new Set();
  let started = false;
  let chosen = false;
  let offscreen = false;
  let away = false;
  const place = (to) => `translateX(${(to * 50).toFixed(2)}cqw)`;
  const still = () => chosen || offscreen || away || reducedMotion.matches;
  function play(walker, count) {
    const lane = walker.parentElement;
    const rig = walker.querySelector(".garden-rig");
    const step = routineStep(walker.dataset.routine, Number(walker.dataset.index), count);
    rig.dataset.motion = step.motion;
    walker.firstElementChild.dataset.facing = step.facing;
    walker.classList.remove("at-end");
    let duration = (step.seconds ?? 0) * 1000;
    if (step.motion === "walk") {
      const distance = (Math.abs(step.to - step.from) * lane.clientWidth) / 2;
      const speed = (GAIT_SPEED * walker.clientWidth) / 120;
      duration = speed > 0 ? (distance / speed) * 1000 : 0;
    }
    if (!duration) {
      walker.style.transform = place(step.to);
      return;
    }
    const animation = walker.animate([{ transform: place(step.from) }, { transform: place(step.to) }], { duration, fill: "forwards" });
    running.add(animation);
    if (still()) animation.pause();
    animation.onfinish = () => {
      running.delete(animation);
      play(walker, count + 1);
    };
  }
  function update() {
    if (!started && !reducedMotion.matches && walkerSupport()) {
      started = true;
      garden.querySelectorAll(".walker").forEach((walker) => play(walker, 0));
    }
    running.forEach((animation) => (still() ? animation.pause() : animation.play()));
    garden.classList.toggle("garden-paused", chosen);
    garden.classList.toggle("garden-resting", (offscreen || away) && !chosen);
  }
  const walkerSupport = () => typeof Element.prototype.animate === "function" && CSS.supports?.("container-type", "inline-size");
  if (pause && !reducedMotion.matches) {
    pause.hidden = false;
    pause.addEventListener("click", () => {
      chosen = !chosen;
      pause.setAttribute("aria-pressed", String(chosen));
      pause.querySelector("span").textContent = chosen ? "Play the garden" : "Pause the garden";
      update();
    });
  }
  reducedMotion.addEventListener("change", () => {
    if (pause) pause.hidden = reducedMotion.matches;
    update();
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      offscreen = !entries[entries.length - 1].isIntersecting;
      update();
    }).observe(garden);
  }
  document.addEventListener("visibilitychange", () => {
    away = document.hidden;
    update();
  });
  update();
})();

// The recording stays on the page. A hidden switch panel can intersect the viewport, so also
// observe the active example. Only a deliberate play can override a pause or an autoplay refusal.
function setupRecordings() {
  const films = document.querySelectorAll("[data-film]");
  if (!films.length || !("IntersectionObserver" in window)) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const saveData = navigator.connection?.saveData;
  const time = (n) => Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
  films.forEach((film) => {
    const video = film.querySelector("video");
    const player = film.querySelector(".film-player");
    const tools = film.querySelector(".film-tools");
    const toggle = film.querySelector(".film-toggle");
    const expand = film.querySelector(".film-expand");
    const seek = film.querySelector('input[type="range"]');
    const clock = film.querySelector(".film-time");
    const chapters = [...(film.closest("[data-chapters]")?.querySelectorAll("[data-play-at]") || [])];
    let currentChapter;
    let resumeAt;
    const markChapter = (seconds) => {
      if (!chapters.length) return;
      const next = chapters.filter((choice) => Number(choice.dataset.playAt) <= seconds).pop();
      if (next === currentChapter) return;
      currentChapter?.removeAttribute("aria-current");
      next?.setAttribute("aria-current", "step");
      currentChapter = next;
    };
    let visible = false;
    let paused = false;
    const active = () => visible && !document.hidden && !film.closest("[inert]");
    const state = () => {
      const stop = video.paused || video.ended;
      toggle.setAttribute("aria-label", stop ? "Play film" : "Pause film");
      film.classList.toggle("film-paused", stop);
    };
    const position = () => {
      const duration = video.duration;
      if (!Number.isFinite(duration) || !duration) return;
      seek.disabled = false;
      markChapter(video.currentTime);
      seek.max = duration;
      seek.value = video.currentTime;
      seek.style.setProperty("--played", 100 * video.currentTime / duration + "%");
      seek.setAttribute("aria-valuetext", time(video.currentTime) + " of " + time(duration));
      clock.textContent = time(video.currentTime) + " / " + time(duration);
    };
    const play = () => video.play().catch((error) => {
      // A quick change of chapter cancels an outstanding play without changing the reader's preference.
      if (error.name !== "AbortError") paused = true;
      if (error.name === "NotSupportedError") unavailable();
      state();
    });
    function update() {
      if (!active()) video.pause();
      else if (!video.controls && !reduced.matches && !saveData && !paused && video.paused) play();
    }
    function controls() {
      video.loop = !reduced.matches && !saveData;
      if (reduced.matches) video.pause();
      state();
      update();
    }
    function fallback() {
      video.controls = true;
      tools.hidden = true;
    }
    function unavailable() {
      fallback();
      const message = film.querySelector(".film-error");
      if (!message.hidden) return;
      // The transcript is outside the fullscreen player.
      if (document.fullscreenElement === player) document.exitFullscreen().catch(() => {
        if (document.fullscreenElement === player) tools.hidden = false;
      });
      chapters.forEach((choice) => { choice.disabled = true; });
      message.hidden = false;
      motion.rise([message], { distance: 6, duration: 280 });
    }
    function togglePlayback() {
      if (video.controls) return;
      paused = !video.paused;
      if (paused) video.pause();
      else {
        // The control can still be visible below a mostly scrolled-off screen.
        if (!visible) video.scrollIntoView({ block: "center", behavior: reduced.matches ? "instant" : "smooth" });
        play();
      }
    }
    // Chapter buttons are also a readable timeline with native video and scripts disabled.
    markChapter(0);
    chapters.forEach((choice) => {
      choice.disabled = false;
      choice.addEventListener("click", () => {
        const at = Number(choice.dataset.playAt);
        paused = false;
        motion.pop(choice);
        resumeAt = video.paused && video.readyState ? at : undefined;
        video.currentTime = at;
        markChapter(at);
        if (!visible || video.getBoundingClientRect().top < 0) {
          video.scrollIntoView({ block: "center", behavior: reduced.matches ? "instant" : "smooth" });
        }
        play();
      });
    });
    toggle.addEventListener("click", togglePlayback);
    video.addEventListener("click", togglePlayback);
    video.addEventListener("play", state);
    video.addEventListener("error", unavailable);
    video.addEventListener("pause", state);
    video.addEventListener("loadedmetadata", () => {
      expand.disabled = false;
      position();
    });
    video.addEventListener("timeupdate", position);
    // When resuming an off-screen film, WebKit can report a completed seek and then
    // display the old position. Check the first frame once, unless the viewer moved on.
    video.addEventListener("seeked", () => {
      const at = resumeAt;
      if (at === undefined) return;
      requestAnimationFrame(() => {
        if (resumeAt !== at || video.seeking) return;
        resumeAt = undefined;
        if (Math.abs(video.currentTime - at) > 1) video.currentTime = at;
      });
    });
    seek.addEventListener("input", () => {
      resumeAt = undefined;
      video.currentTime = Number(seek.value);
    });
    if (document.fullscreenEnabled && player.requestFullscreen) {
      expand.hidden = false;
      expand.addEventListener("click", async () => {
        try {
          if (document.fullscreenElement === player) await document.exitFullscreen();
          else await player.requestFullscreen();
        } catch {
          fallback();
        }
      });
      document.addEventListener("fullscreenchange", () => {
        expand.setAttribute("aria-label", document.fullscreenElement === player ? "Exit full screen" : "Full screen");
      });
    } else if (video.webkitEnterFullscreen) {
      expand.hidden = false;
      expand.disabled = !video.readyState;
      expand.addEventListener("click", () => {
        try {
          video.webkitEnterFullscreen();
        } catch {
          fallback();
        }
      });
    }
    new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.3;
      update();
    }, { threshold: [0, 0.3] }).observe(video);
    const panel = film.closest("[data-pane]");
    if (panel) new MutationObserver(update).observe(panel, { attributes: true, attributeFilter: ["inert"] });
    document.addEventListener("visibilitychange", update);
    reduced.addEventListener?.("change", controls);
    if (video.error) return unavailable();
    video.controls = false;
    tools.hidden = false;
    controls();
  });
}
setupRecordings();

// Sprouts feature tour: tabs over real app screens (arrow keys, Home and End). A selection card slides to the chosen
// tab and the panels hand over in a short staged motion; reduced motion swaps them at once. Without this script every
// panel shows, stacked.
(() => {
  const tour = document.querySelector("[data-tour]");
  if (!tour) return;
  const nav = tour.querySelector(".tour-nav");
  const tabs = [...tour.querySelectorAll('[role="tab"]')];
  const panels = tabs.map((tab) => document.getElementById(tab.getAttribute("aria-controls")));
  if (!nav || !tabs.length || panels.some((panel) => !panel)) return;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const still = () => reducedMotion.matches || typeof Element.prototype.animate !== "function";
  const settleEase = "cubic-bezier(0.16, 1, 0.3, 1)";
  const selection = motion.selection(nav, "tour-indicator");
  const slide = (tab) => {
    nav.dataset.selected = `#${tab.id}`;
    selection.move(tab);
  };
  let current = -1;
  let running = [];
  const decoded = (img) =>
    !img || (img.complete && img.naturalWidth)
      ? Promise.resolve()
      : Promise.race([
          (img.loading = "eager", img.decode().catch(() => {})),
          new Promise((resolve) => setTimeout(resolve, 400)),
        ]);
  const base = (el) => {
    const filter = getComputedStyle(el).filter;
    return filter === "none" ? "" : `${filter} `;
  };
  function settle() {
    running.forEach((animation) => animation.cancel());
    running = [];
    panels.forEach((panel, i) => {
      panel.hidden = i !== current;
      panel.classList.remove("is-entering", "is-leaving");
    });
  }

  async function select(index, focus) {
    if (focus) {
      tabs[index].focus({ preventScroll: true });
      tabs[index].scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    if (index === current) return;
    const previous = current;
    current = index;
    tabs.forEach((tab, i) => {
      tab.setAttribute("aria-selected", String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
    });
    slide(tabs[index]);
    settle();
    if (previous < 0 || still()) return;
    const incoming = panels[index];
    const outgoing = panels[previous];
    outgoing.hidden = false;
    const image = incoming.querySelector("img");
    await decoded(image);
    if (current !== index) return;
    const dir = index > previous ? 1 : -1;
    const run = (el, keyframes, options) => {
      if (!el) return;
      running.push(el.animate(keyframes, { fill: "both", ...options }));
    };
    outgoing.classList.add("is-leaving");
    incoming.hidden = false;
    incoming.classList.add("is-entering");
    // Out: the old words and screen drift away in the direction of travel.
    run(outgoing.querySelector(".tour-copy"), [
      { opacity: 1, transform: "none" },
      { opacity: 0, transform: `translateY(${-10 * dir}px)` },
    ], { duration: 140, easing: "cubic-bezier(0.4, 0, 1, 1)" });
    const old = outgoing.querySelector(".tour-shot img");
    if (old) {
      const f = base(old);
      run(old, [
        { opacity: 1, transform: "none", filter: `${f}blur(0px)` },
        { opacity: 0, transform: `translateY(${-16 * dir}px) scale(0.985)`, filter: `${f}blur(4px)` },
      ], { duration: 260, easing: "cubic-bezier(0.4, 0, 1, 1)" });
    }
    // In, once the old words are gone: the heading, then the text, then the screen rises into place.
    [...incoming.querySelectorAll(".tour-copy > *")].forEach((el, i) =>
      run(el, [
        { opacity: 0, transform: `translateY(${16 * dir}px)` },
        { opacity: 1, transform: "none" },
      ], { duration: 480, delay: 170 + i * 60, easing: settleEase }),
    );
    if (image) {
      const f = base(image);
      run(image, [
        { opacity: 0, transform: `translateY(${26 * dir}px) scale(0.965)`, filter: `${f}blur(8px)` },
        { opacity: 1, transform: "none", filter: `${f}blur(0px)` },
      ], { duration: 640, delay: 150, easing: settleEase });
    }
    await Promise.allSettled(running.map((animation) => animation.finished));
    if (current === index) settle();
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(i, false));
    tab.addEventListener("keydown", (event) => {
      const last = tabs.length - 1;
      const next = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: last }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select((next + tabs.length) % tabs.length, true);
    });
  });
  // Load every screen once the tour is near, so switching never waits on the network.
  if ("IntersectionObserver" in window) {
    const near = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      panels.forEach((panel) => panel.querySelector("img")?.setAttribute("loading", "eager"));
      near.disconnect();
    }, { rootMargin: "800px 0px" });
    near.observe(tour);
  }
  tour.classList.add("tour-ready");
  select(0, false);
})();

// Palette and navigation. The inline head script makes the same initial choice before the first paint.
(() => {
  const root = document.documentElement;
  const system = matchMedia("(prefers-color-scheme: light)");
  const buttons = document.querySelectorAll("[data-mode]");
  let explicit;
  try { explicit = localStorage.getItem("vej-theme"); } catch {}
  let transition;
  const update = () => {
    const theme = explicit === "day" || explicit === "night" ? explicit : system.matches ? "day" : "night";
    root.dataset.theme = theme;
    buttons.forEach((button) => button.setAttribute("aria-label", theme === "day" ? "Switch to night" : "Switch to day"));
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.content = theme === "day" ? "#f8f5e9" : "#002e2e";
    });
  };
  function change() {
    transition?.skipTransition();
    if (!motion.on() || !document.startViewTransition) {
      update();
      return;
    }
    root.classList.add("theme-change");
    const current = document.startViewTransition(update);
    transition = current;
    current.finished.finally(() => {
      if (current === transition) {
        root.classList.remove("theme-change");
        transition = null;
      }
    });
  }
  update();
  buttons.forEach((button) => button.addEventListener("click", () => {
    explicit = (explicit || root.dataset.theme) === "day" ? "night" : "day";
    try { localStorage.setItem("vej-theme", explicit); } catch {}
    change();
  }));
  system.addEventListener("change", () => { if (!explicit) change(); });
  window.addEventListener("storage", (event) => {
    if (event.key === "vej-theme" || event.key === null) {
      explicit = event.newValue;
      change();
    }
  });

  // Mobile navigation and footer groups share a reversible disclosure. A wide footer is always visible.
  document.querySelectorAll("[data-menu], [data-foot]").forEach((button) => {
    const panel = document.getElementById(button.getAttribute("aria-controls"));
    const menu = button.hasAttribute("data-menu");
    const compact = matchMedia(menu ? "(max-width: 930px)" : "(max-width: 760px)");
    let running = [];
    function show(open, animate = true) {
      const start = panel.getBoundingClientRect().height;
      running.forEach((animation) => animation.cancel());
      running = [];
      panel.hidden = false;
      panel.inert = !open;
      button.setAttribute("aria-expanded", String(open));
      if (menu) button.setAttribute("aria-label", open ? "Close menu" : "Menu");
      if (!animate || !motion.on()) {
        panel.hidden = !open;
        panel.style.overflow = "";
        return;
      }
      const end = open ? panel.offsetHeight : 0;
      panel.style.overflow = "hidden";
      const slide = panel.animate([{height: start + "px"}, {height: end + "px"}],
        {duration: open ? 460 : 240, easing: open ? motion.settle : motion.leave, fill: "both"});
      const links = [...panel.children];
      running = [slide, ...(open ? motion.rise(links, {delay: 35, step: 45, distance: 9, duration: 420}) : motion.drift(links, {distance: 6}))];
      motion.done(running).then(() => {
        if (slide !== running[0]) return;
        panel.hidden = !open;
        panel.style.overflow = "";
        running.forEach((animation) => animation.cancel());
        running = [];
      });
    }
    const reset = () => show(!menu && !compact.matches, false);
    reset();
    compact.addEventListener("change", reset);
    button.addEventListener("click", () => show(button.getAttribute("aria-expanded") !== "true"));
    (menu ? button.closest("header") : button.parentElement).addEventListener("keydown", (event) => {
      if (event.key === "Escape" && compact.matches && !panel.inert) {
        show(false);
        button.focus({preventScroll:true});
      }
    });
    if (menu) document.addEventListener("click", (event) => {
      if (!panel.inert && !button.contains(event.target) && !panel.contains(event.target)) show(false);
    });
  });
})();

// Examples are local illustrations. Every outcome is ordinary HTML and is readable without scripts.
(() => {
  const byHash = () => document.getElementById(location.hash.slice(1));
  // Only the last selection owns the outgoing animation, including after a quick reversal.
  function stage(panes) {
    const group = document.createElement("div");
    group.className = "switch-stage";
    panes[0].before(group);
    group.append(...panes);
    let active;
    let running = [];
    function present(next, animate = true) {
      if (!next || next === active) return;
      const previous = active;
      active = next;
      running.forEach((anim) => anim.cancel());
      panes.forEach((pane) => {
        pane.classList.remove("leaving");
        pane.inert = pane !== next;
      });
      if (!previous || !animate || !motion.on()) return;
      const dir = panes.indexOf(next) > panes.indexOf(previous) ? 1 : -1;
      previous.classList.add("leaving");
      const outgoing = motion.drift([previous], {dir, distance: 8});
      const incoming = motion.rise([next], {dir, distance: 13, delay: 115});
      running = [...outgoing, ...incoming];
      motion.done(outgoing).then(() => {
        if (running[0] === outgoing[0]) previous.classList.remove("leaving");
      });
      motion.done(running).then(() => {
        if (running[0] !== outgoing[0]) return;
        running.forEach((anim) => anim.cancel());
        running = [];
      });
    }
    return present;
  }

  function choices(tabs, onSelect, initial) {
    const buttons = [...tabs.querySelectorAll("button")];
    const slider = motion.selection(tabs, "rail");
    tabs.classList.add("has-rail");
    tabs.setAttribute("role", "group");
    tabs.dataset.selected = 'button[aria-pressed="true"]';
    const choose = (button, animate = true) => {
      buttons.forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
      slider.move(button);
      onSelect(button, animate);
    };
    buttons.forEach((button, index) => {
      button.addEventListener("click", () => choose(button));
      button.addEventListener("keydown", (event) => {
        const last = buttons.length - 1;
        const positions = {Home: 0, End: last, ArrowLeft: index - 1, ArrowUp: index - 1, ArrowRight: index + 1, ArrowDown: index + 1};
        if (!Object.hasOwn(positions, event.key) || event.altKey || event.metaKey || event.ctrlKey) return;
        event.preventDefault();
        const target = buttons.at(positions[event.key] % buttons.length);
        target.focus({preventScroll:true});
        choose(target);
      });
    });
    choose(initial || tabs.querySelector(tabs.dataset.selected) || buttons[0], false);
    return choose;
  }

  document.querySelectorAll("[data-switch]").forEach((group, i) => {
    const tabs = group.querySelector(".tabs");
    const buttons = [...tabs.querySelectorAll("[data-tab]")];
    const panes = [...group.querySelectorAll(":scope > [data-pane]")];
    const panelFor = (button) => panes.find((pane) => pane.dataset.pane === button.dataset.tab);
    const selectionForHash = () => buttons.find((button) => panelFor(button).contains(byHash()));
    buttons.forEach((button, j) => {
      const pane = panelFor(button);
      pane.id ||= "panel-" + i + "-" + j;
      button.setAttribute("aria-controls", pane.id);
    });
    const present = stage(panes);
    const choose = choices(tabs, (button, animate) => {
      const pane = panelFor(button);
      present(pane, animate);
      if (animate && motion.on()) {
        pane.querySelectorAll(".meter > div").forEach((meter, index) => {
          meter.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
            { delay: 140 + 55 * index, duration: 540, easing: motion.settle, fill: "backwards" });
        });
      }
      // When a reader arrived by deep link, keep that link in sync with what is visible.
      if (animate && selectionForHash() && !pane.contains(byHash())) {
        history.replaceState(history.state, "", pane.id.startsWith("panel-") ? location.pathname + location.search : "#" + pane.id);
      }
    }, selectionForHash());
    window.addEventListener("hashchange", () => {
      const button = selectionForHash();
      if (button) choose(button);
    });
    // Detection may finish after a person has already chosen a different installer.
    if (group.classList.contains("platforms")) {
      let touched = false;
      tabs.addEventListener("click", () => { touched = true; });
      tabs.addEventListener("keydown", () => { touched = true; });
      group.addEventListener("platform", (event) => {
        const button = buttons.find((item) => panelFor(item).dataset.platform === event.detail);
        if (!touched && !selectionForHash() && button) choose(button, false);
      });
    }
  });

  document.querySelectorAll("[data-fx]").forEach((example) => {
    const states = [...example.querySelectorAll(":scope > [data-state]")];
    const present = stage(states);
    present(states[0], false);
    example.addEventListener("click", (event) => {
      const action = event.target.closest("[data-act]");
      if (!action || action.closest("[inert]")) return;
      const next = states.find((pane) => pane.dataset.state === action.dataset.act);
      present(next);
      next.tabIndex = -1;
      next.focus({preventScroll:true});
    });
  });

  const filters = document.querySelector("[data-filters]");
  if (filters) {
    const cards = [...document.querySelectorAll("[data-group]")];
    const grid = cards[0].parentElement;
    let selected;
    let running = [];
    const linkedFilter = () => {
      const current = byHash();
      return current && filters.contains(current) && current.hasAttribute("data-tab") ? current : null;
    };
    const filterFromHash = () => linkedFilter() || filters.querySelector('[data-tab="all"]');
    const selectFilter = choices(filters, (button, animate) => {
      const key = button.dataset.tab;
      if (selected === key) return;
      selected = key;
      if (animate && (button.id || linkedFilter())) {
        const hash = button.id ? "#" + button.id : "";
        history.replaceState(history.state, "", location.pathname + location.search + hash);
      }
      running.forEach((animation) => animation.cancel());
      const update = () => {
        cards.forEach((card) => {
          if (key === "films") card.hidden = !card.hasAttribute("data-watch");
          else if (key === "goals") card.hidden = !card.hasAttribute("data-goal");
          else card.hidden = key !== "all" && !card.dataset.group.split(" ").includes(key);
        });
      };
      if (!animate || !motion.on()) return update();
      const exit = motion.drift([grid]);
      running = exit;
      motion.done(exit).then(() => {
        if (running !== exit) return;
        exit[0].cancel();
        update();
        running = motion.rise(cards.filter((card) => !card.hidden), {step:50});
      });
    }, filterFromHash());
    window.addEventListener("hashchange", () => selectFilter(filterFromHash(), false));
  }

  const topics = document.querySelector("[data-topics]");
  if (topics) {
    const message = topics.querySelector("textarea");
    const prompts = {general:"", pilot:"I'd like to try Sprouts with my team.", iphone:"I'd like access to the Sprouts iPhone app."};
    let suggested = "";
    const fromLink = () => byHash()?.closest("[data-topic]");
    const choose = choices(topics.querySelector(".tabs"), (button, animate) => {
      if (!message.value || message.value === suggested) {
        suggested = prompts[button.dataset.topic];
        message.value = suggested;
        if (animate) motion.rise([message], {distance: 5, duration: 420});
      }
      if (animate) history.replaceState(history.state, "", "#" + button.id);
    }, fromLink());
    window.addEventListener("hashchange", () => { if (fromLink()) choose(fromLink()); });
  }

  const expand = document.querySelector("[data-expand]");
  if (expand) {
    const sections = [...document.querySelectorAll(".fulldoc details")];
    const expanded = (item) => item.open && !item.dataset.closing;
    const allOpen = () => sections.every(expanded);
    function reflect() {
      const open = allOpen();
      const label = open ? "Collapse all sections" : "Expand all sections";
      const text = expand.querySelector("span");
      if (text.textContent !== label) {
        text.textContent = label;
        motion.rise([text], {distance:5});
      }
      expand.setAttribute("aria-expanded", String(open));
    }
    sections.forEach((section) => section.addEventListener("toggle", reflect));
    expand.addEventListener("click", () => {
      const open = !allOpen();
      sections.forEach((section) => {
        if (expanded(section) !== open) section.querySelector("summary").click();
      });
      reflect();
    });
    reflect();
  }

  function revealAnchor() {
    const target = byHash();
    if (!target && location.pathname === "/") {
      // Old links to these home sections now lead to dedicated pages.
      const pages = { "#models": "/models/", "#developers": "/developers/", "#newsletter": "/access/#newsletter" };
      if (Object.hasOwn(pages, location.hash)) location.replace(pages[location.hash]);
    }
    if (!target) return;
    let section = target.closest("details");
    while (section) {
      section.open = true;
      section = section.parentElement.closest("details");
    }
  }
  revealAnchor();
  window.addEventListener("hashchange", revealAnchor);
  document.documentElement.classList.add("enhanced");
})();

// Reveal the cast where the reader can see it. Rigs outside the interactive garden play two cycles at most.
(() => {
  if (!("IntersectionObserver" in window) || !motion.on()) return;
  const characters = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.remove("waiting");
      characters.unobserve(entry.target);
    }
  });
  document.querySelectorAll(".garden-character:not(.garden .garden-character, .cast-card .garden-character)").forEach((character) => {
    character.classList.add("waiting");
    characters.observe(character);
  });
})();

// Downloads: each download button offers the visitor's own computer. Pages are written for the Mac; on Windows or Linux
// the button and the line under it switch to that platform and rise into place, the menu marks it, and on the download
// page its card is marked "Your computer". Phones keep the buttons and say where to download. Then "Version X.Y.Z · N MB"
// comes from that platform's release metadata. Every link is a stable download, so the page works as written if any
// of this fails.
(() => {
  const buttons = [...document.querySelectorAll("a[data-download]")];
  const abouts = [...document.querySelectorAll("[data-download-platform]")];
  const slots = document.querySelectorAll("[data-download-version]");
  if (!buttons.length && !document.querySelector("[data-platform]")) return;
  const base = "https://downloads.itsvej.com/sprouts/desktop";
  const linux = (arch, label) => ({
    card: "linux",
    button: "Download for Linux",
    href: `${base}/linux/Sprouts-${arch}.deb`,
    about: `Linux beta · A .deb for ${label}, on Debian, Ubuntu and similar`,
    metadata: `${base}/linux/latest.json`,
    release: (info) => ({ version: info.version, bytes: info.debs && info.debs[arch] && info.debs[arch].bytes }),
  });
  const platforms = {
    mac: { card: "mac", metadata: `${base}/latest.json`, release: (info) => info },
    windows: {
      card: "windows",
      button: "Download for Windows",
      href: `${base}/windows/Sprouts-x64.exe`,
      about: "Windows beta · For Windows 11 on a 64-bit Intel or AMD PC",
      metadata: `${base}/beta/windows/releases.json`,
      release: (feed) => {
        const current = Array.isArray(feed.releases) && feed.releases.find((release) => release && release.version === feed.currentRelease);
        return { version: feed.currentRelease, bytes: current && current.updateTo && current.updateTo.size };
      },
    },
    "linux-x64": linux("amd64", "64-bit Intel or AMD PCs"),
    "linux-arm64": linux("arm64", "ARM64 computers"),
    iphone: { card: "iphone", tag: "Your phone", about: "Sprouts runs on your Mac or PC. Open this page there to download it." },
    android: { about: "Sprouts runs on your Mac or PC. Open this page there to download it." },
  };
  // Phones first: Android reports Linux and iPadOS reports a Mac, so touch decides an iPad. Anything else Sprouts has no
  // download for (ChromeOS, 32-bit ARM) is unknown and keeps the page as written.
  function guess() {
    const agent = navigator.userAgent || "";
    const name = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
    if (/Android/i.test(agent)) return "android";
    if (/iPhone|iPad|iPod/i.test(agent) || (navigator.maxTouchPoints > 1 && /Mac/i.test(name))) return "iphone";
    if (/CrOS/i.test(agent)) return "unknown";
    if (/Win/i.test(name) || /Windows NT/i.test(agent)) return "windows";
    if (/Mac/i.test(name) || /Macintosh/i.test(agent)) return "mac";
    if (/Linux/i.test(name) || /X11|Linux/i.test(agent)) {
      const machine = `${name} ${agent}`;
      if (/aarch64|arm64/i.test(machine)) return "linux-arm64";
      return /arm/i.test(machine) ? "unknown" : "linux-x64";
    }
    return "unknown";
  }
  // Chromium reports x86_64 in its user agent on every Linux; ask it for the real architecture when it can tell.
  function detect() {
    const key = guess();
    const data = navigator.userAgentData;
    if (key !== "linux-x64" || !data || typeof data.getHighEntropyValues !== "function") return Promise.resolve(key);
    return data.getHighEntropyValues(["architecture", "bitness"]).then(
      (values) => (values.architecture !== "arm" ? key : values.bitness === "64" ? "linux-arm64" : "unknown"),
      () => key,
    );
  }
  function offer(key, platform) {
    const changed = [];
    const android = document.querySelector("[data-android]");
    if (key === "android" && android) {
      document.querySelector("[data-installer-intro]").hidden = true;
      android.hidden = false;
      changed.push(android);
    }
    if (platform.button)
      buttons.forEach((button) => {
        button.textContent = platform.button;
        button.href = platform.href;
        changed.push(button);
      });
    if (platform.about)
      abouts.forEach((about) => {
        about.textContent = platform.about;
        changed.push(about.parentElement);
      });
    document.querySelectorAll(`[data-download-option="${key}"]`).forEach((option) => option.setAttribute("aria-current", "true"));
    document.querySelectorAll(`[data-platform="${platform.card}"]`).forEach((card) => {
      card.classList.add("is-current");
      const preferred = card.querySelector("[data-download-option][aria-current]");
      if (preferred) {
        const actions = preferred.parentElement;
        actions.querySelectorAll("a").forEach((link) => link.classList.toggle("outline", link !== preferred));
        actions.prepend(preferred);
      }
      card.closest("[data-switch]")?.dispatchEvent(new CustomEvent("platform", {detail: platform.card}));
      const tag = card.querySelector(".platform-tag");
      if (!tag) return;
      if (platform.tag) tag.textContent = platform.tag;
      tag.hidden = false;
      changed.push(tag);
    });
    motion.rise(changed, { distance: 6, duration: 420, step: 0 });
  }
  function version(platform) {
    if (!slots.length || !platform.metadata || typeof fetch !== "function") return;
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = setTimeout(() => controller && controller.abort(), 5000);
    fetch(platform.metadata, { cache: "no-cache", signal: controller && controller.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("unavailable"))))
      .then((info) => {
        const release = info && platform.release(info);
        if (!release || typeof release.version !== "string" || !/^\d+\.\d+\.\d+([-+.][0-9A-Za-z.-]+)?$/.test(release.version)) return;
        const megabytes = Number.isFinite(release.bytes) && release.bytes > 0 ? Math.max(1, Math.round(release.bytes / 1e6)) : 0;
        const text = ` · Version ${release.version}${megabytes ? ` · ${megabytes} MB` : ""}`;
        slots.forEach((slot) => {
          const pane = slot.closest("[data-platform]");
          if (pane && pane.dataset.platform !== platform.card) return;
          slot.textContent = text;
          motion.rise([slot], { distance: 6, duration: 420 });
        });
      })
      .catch(() => {})
      .finally(() => clearTimeout(timer));
  }
  detect().then((key) => {
    const platform = platforms[key] || platforms.mac;
    if (platforms[key]) offer(key, platform);
    version(platform);
  });
})();

// Page motion: enhance native navigation without delaying it or hiding content.
(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const animations = new Set();
  function enter(element, delay = 0) {
    if (reducedMotion.matches || !element.animate) return;
    const animation = element.animate(
      [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }],
      { duration: 480, delay, fill: "backwards", easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    animations.add(animation);
    animation.finished.catch(() => {}).finally(() => animations.delete(animation));
  }
  function intro(event) {
    // The native page transition already animates arrivals from another page.
    if (event?.viewTransition || performance.getEntriesByType("navigation")[0]?.type === "back_forward") return;
    document.querySelectorAll(".hero > :first-child, .page-hero, .journal-hero, .home-hero .word, .hero-layout .intro, .exchange > *").forEach((element, index) => enter(element, index * 70));
  }
  if ("PageRevealEvent" in window) {
    window.addEventListener("pagereveal", intro, { once: true });
  } else {
    requestAnimationFrame(() => intro());
  }
  if ("IntersectionObserver" in window && !reducedMotion.matches) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        if (entry.target.getBoundingClientRect().top < 0) return;
        // Cards in one row arrive in sequence rather than all at once.
        const siblings = entry.target.parentElement ? [...entry.target.parentElement.children] : [];
        enter(entry.target, Math.min(siblings.indexOf(entry.target), 4) * 60);
      });
    }, { threshold: 0.12 });
    const revealed = [
      ".section-head",
      ".homegate .gatedemo",
      ".steps > li",
      ".daylog .logitem",
      ".casegrid > article",
      ".journal-row",
      ".modelrow",
      ".plan",
      ".ending .tail",
    ].join(", ");
    document.querySelectorAll(revealed).forEach((element) => {
      // Leave the first viewport and direct fragment destinations visible immediately.
      if (element.getBoundingClientRect().top >= window.innerHeight) observer.observe(element);
    });
    reducedMotion.addEventListener("change", () => {
      if (reducedMotion.matches) observer.disconnect();
    });
  }
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) animations.forEach((animation) => animation.cancel());
  });

  const indicator = document.createElement("div");
  indicator.className = "page-loading";
  indicator.setAttribute("aria-hidden", "true");
  const status = document.createElement("div");
  status.className = "sr-only";
  status.setAttribute("role", "status");
  document.body.append(indicator, status);
  let loadingTimer;
  let recoveryTimer;
  function resetLoading() {
    clearTimeout(loadingTimer);
    clearTimeout(recoveryTimer);
    document.documentElement.classList.remove("is-navigating");
    status.textContent = "";
  }
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.("a[href]");
    if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || !/\/$|\.html$/.test(url.pathname)) return;
    if (url.pathname === location.pathname && url.search === location.search) return;
    resetLoading();
    // Fast pages need no spinner; this is an indeterminate wait indicator, not a percentage.
    loadingTimer = setTimeout(() => {
      document.documentElement.classList.add("is-navigating");
      status.textContent = "Loading page.";
    }, 180);
    // Recover if navigation is cancelled or the destination does not respond.
    recoveryTimer = setTimeout(resetLoading, 10000);
  });
  window.addEventListener("pageshow", resetLoading);
  window.addEventListener("pagehide", resetLoading);
})();

// Extraction showcase: link hover and keyboard focus between fields and evidence spans.
(() => {
  if (typeof document.querySelectorAll !== "function") return;
  document.querySelectorAll(".extraction-showcase").forEach((showcase) => {
    const fields = showcase.querySelectorAll ? showcase.querySelectorAll(".field-item[data-field]") : [];
    const marks = showcase.querySelectorAll ? showcase.querySelectorAll(".doc-text mark[data-field]") : [];
    function setActive(name) {
      fields.forEach((f) => f.classList && f.classList.toggle("is-active", Boolean(name && f.dataset?.field === name)));
      marks.forEach((m) => m.classList && m.classList.toggle("is-active", Boolean(name && m.dataset?.field === name)));
    }
    fields.forEach((field) => {
      field.addEventListener?.("mouseenter", () => setActive(field.dataset?.field));
      field.addEventListener?.("mouseleave", () => setActive(null));
      field.addEventListener?.("focus", () => setActive(field.dataset?.field));
      field.addEventListener?.("blur", () => setActive(null));
    });
    marks.forEach((mark) => {
      mark.addEventListener?.("mouseenter", () => setActive(mark.dataset?.field));
      mark.addEventListener?.("mouseleave", () => setActive(null));
    });
  });
})();
