"use strict";

document.getElementById("pickArchive").onclick = () => document.getElementById("file").click();

(() => {
  const demo = document.getElementById("sample");
  if (!demo) return;
  const $sample = (id) => document.getElementById(id);
  const list = $sample("sample-scroll");
  const input = $sample("sample-search");
  const output = $sample("sample-matches");
  const previous = $sample("sample-prev");
  const next = $sample("sample-next");
  const searchToggle = $sample("sample-search-open");
  const dateToggle = $sample("sample-date-open");
  const searchPanel = $sample("sample-search-bar");
  const datePanel = $sample("sample-date-bar");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const lines = [...demo.querySelectorAll(".sample-message p")].map((node) => ({node, text: node.textContent}));
  let activePanel = null, matches = [], current = 0, revision = 0;

  function scrollToRow(row, smooth = true) {
    if (!row) return;
    const target = row.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop - 14;
    list.scrollTo({top: target, behavior: smooth && !reduced.matches ? "smooth" : "instant"});
  }

  function activate(index, smooth = true) {
    if (!matches.length) return;
    current = (index + matches.length) % matches.length;
    matches.forEach((mark, i) => mark.classList.toggle("current-match", i === current));
    output.textContent = (current + 1) + " of " + matches.length;
    scrollToRow(matches[current].closest(".sample-message"), smooth);
  }

  function find({jump = true} = {}) {
    const q = input.value.trim().toLowerCase();
    matches = [];
    for (const {node, text} of lines) {
      if (!q) { node.textContent = text; continue; }
      const lower = text.toLowerCase();
      const fragment = document.createDocumentFragment();
      let start = 0, hit;
      while ((hit = lower.indexOf(q, start)) >= 0) {
        fragment.append(text.slice(start, hit));
        const marker = document.createElement("mark");
        marker.textContent = text.slice(hit, hit + q.length);
        fragment.append(marker);
        matches.push(marker);
        start = hit + q.length;
      }
      fragment.append(text.slice(start));
      node.replaceChildren(fragment);
    }
    previous.disabled = next.disabled = matches.length < 2;
    output.textContent = q ? (matches.length ? "" : "No matches") : "";
    if (jump && matches.length) activate(0);
  }

  function setPanel(target) {
    const ticket = ++revision;
    if (window.gsap) {
      window.gsap.killTweensOf([searchPanel, datePanel]);
      window.gsap.set([searchPanel, datePanel], {clearProps: "opacity,transform"});
    }
    activePanel = target;
    searchPanel.hidden = target !== "search";
    datePanel.hidden = target !== "date";
    searchToggle.setAttribute("aria-expanded", String(target === "search"));
    dateToggle.setAttribute("aria-expanded", String(target === "date"));
    if (target !== "search") { input.value = ""; find({jump: false}); }
    if (target === "search") {
      input.focus({preventScroll: true});
      if (!input.value) output.textContent = "Try coffee";
    }
    if (target === "date") datePanel.querySelector("button").focus({preventScroll: true});
    if (!target || reduced.matches || !window.gsap) return;
    const panel = target === "search" ? searchPanel : datePanel;
    window.gsap.killTweensOf(panel);
    window.gsap.fromTo(panel, {opacity: .55, y: -5}, {opacity: 1, y: 0, duration: .19,
      ease: "power2.out", onComplete: () => { if (ticket === revision) window.gsap.set(panel, {clearProps: "opacity,transform"}); }
    });
  }

  searchToggle.addEventListener("click", () => setPanel(activePanel === "search" ? null : "search"));
  dateToggle.addEventListener("click", () => setPanel(activePanel === "date" ? null : "date"));
  input.addEventListener("input", () => find());
  previous.addEventListener("click", () => activate(current - 1));
  next.addEventListener("click", () => activate(current + 1));
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); activate(current + (event.shiftKey ? -1 : 1)); }
  });
  demo.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !activePanel) return;
    const trigger = activePanel === "search" ? searchToggle : dateToggle;
    setPanel(null);
    trigger.focus();
  });

  for (const button of datePanel.querySelectorAll("[data-sample-date]")) {
    button.addEventListener("click", () => {
      const row = $sample(button.dataset.sampleDate);
      setPanel(null);
      dateToggle.focus({preventScroll: true});
      scrollToRow(row);
      if (!reduced.matches && row.animate) {
        row.animate([{opacity: .55}, {opacity: 1}], {duration: 230, easing: "ease-out"});
      }
    });
  }
})();
