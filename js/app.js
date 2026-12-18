/* SnapConvert — 100% client-side image converter */
(function () {
  "use strict";

  const MAX_FILES = 50;
  const FORMATS = {
    png: { mime: "image/png", label: "PNG", ext: "png" },
    jpeg: { mime: "image/jpeg", label: "JPG", ext: "jpg" },
    webp: { mime: "image/webp", label: "WebP", ext: "webp" },
  };
  const ACCEPTED = ["image/png", "image/jpeg", "image/jpg", "image/webp"];

  const $ = (id) => document.getElementById(id);
  const dropzone = $("dropzone");
  const fileInput = $("file-input");
  const controls = $("controls");
  const formatGroup = $("format-group");
  const quality = $("quality");
  const qualityValue = $("quality-value");
  const qualityNote = $("quality-note");
  const resizeToggle = $("resize-toggle");
  const resizeKnob = $("resize-knob");
  const resizeOptions = $("resize-options");
  const resizePreset = $("resize-preset");
  const customWidthWrap = $("custom-width-wrap");
  const customWidth = $("custom-width");
  const hint = $("hint");
  const resultsSection = $("results-section");
  const resultsGrid = $("results-grid");
  const summary = $("summary");
  const downloadAllBtn = $("download-all");
  const addMoreBtn = $("add-more");
  const clearAllBtn = $("clear-all");
  const toastEl = $("toast");
  const toastBox = $("toast-box");

  const DEFAULT_HINT = "No files yet. Your images stay on this device.";
  const state = {
    items: [],
    format: "webp",
    quality: 80,
    resizeEnabled: false,
    resizePreset: "original",
    resizeWidth: 0,
  };
  let nextId = 1;
  let convertTimer = null;
  let widthTimer = null;
  let toastTimer = null;
  const renderedIds = new Set();
  const webpSupported = (function () {
    try {
      return document.createElement("canvas").toDataURL("image/webp").indexOf("data:image/webp") === 0;
    } catch (e) {
      return false;
    }
  })();

  /* ---------- Helpers ---------- */

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function formatBytes(bytes) {
    if (bytes == null || isNaN(bytes)) return "—";
    if (bytes < 1024) return bytes + " B";
    const kb = bytes / 1024;
    if (kb < 1024) return (kb < 10 ? kb.toFixed(1) : Math.round(kb)) + " KB";
    const mb = kb / 1024;
    return (mb < 10 ? mb.toFixed(2) : mb.toFixed(1)) + " MB";
  }

  function sourceFormatLabel(file) {
    const t = (file.type || "").toLowerCase();
    if (t === "image/png") return "PNG";
    if (t === "image/jpeg" || t === "image/jpg") return "JPG";
    if (t === "image/webp") return "WebP";
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    if (ext === "png") return "PNG";
    if (ext === "jpg" || ext === "jpeg") return "JPG";
    if (ext === "webp") return "WebP";
    return "IMG";
  }

  function baseName(name) {
    return name.replace(/\.[^.]+$/, "") || "image";
  }

  function showToast(message) {
    toastBox.textContent = message;
    toastEl.classList.remove("opacity-0");
    toastEl.classList.add("opacity-100");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("opacity-100");
      toastEl.classList.add("opacity-0");
    }, 3200);
  }

  function setHint(text) {
    hint.textContent = text;
  }

  /* ---------- Theme ---------- */

  function applyTheme(dark) {
    document.documentElement.classList.toggle("dark", dark);
    $("icon-sun").classList.toggle("hidden", dark);
    $("icon-moon").classList.toggle("hidden", !dark);
    const btn = $("theme-toggle");
    btn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    document.querySelector('meta[name="theme-color"]').setAttribute("content", dark ? "#0F172A" : "#F8FAFC");
  }

  $("theme-toggle").addEventListener("click", function () {
    const isDark = !document.documentElement.classList.contains("dark");
    applyTheme(isDark);
    try {
      localStorage.setItem("snapconvert-theme", isDark ? "dark" : "light");
    } catch (e) {}
  });

  /* ---------- Slider fill ---------- */

  function updateSliderFill() {
    const min = Number(quality.min);
    const max = Number(quality.max);
    const val = Number(quality.value);
    const pct = ((val - min) / (max - min)) * 100;
    quality.style.setProperty("--fill", pct + "%");
    qualityValue.textContent = val + "%";
  }

  /* ---------- Controls state ---------- */

  function syncControls() {
    const hasItems = state.items.length > 0;
    controls.disabled = !hasItems;
    controls.classList.toggle("opacity-60", !hasItems);
    controls.classList.toggle("opacity-100", hasItems);

    Array.from(formatGroup.querySelectorAll("[data-format]")).forEach(function (btn) {
      btn.setAttribute("aria-checked", btn.dataset.format === state.format ? "true" : "false");
    });

    const isPng = state.format === "png";
    quality.disabled = isPng;
    qualityValue.classList.toggle("opacity-40", isPng);
    qualityNote.textContent = isPng
      ? "PNG is lossless. The quality slider does not apply."
      : state.format === "jpeg"
      ? "Lower quality gives smaller JPG files. 75–85% is a good balance."
      : "Lower quality gives smaller WebP files. 75–85% is a good balance.";

    resizeToggle.setAttribute("aria-checked", state.resizeEnabled ? "true" : "false");
    resizeKnob.classList.toggle("translate-x-6", state.resizeEnabled);
    resizeKnob.classList.toggle("translate-x-1", !state.resizeEnabled);
    resizeToggle.classList.toggle("bg-indigo-600", state.resizeEnabled);
    resizeToggle.classList.toggle("bg-slate-300", !state.resizeEnabled);
    resizeToggle.classList.toggle("dark:bg-slate-600", !state.resizeEnabled);

    resizeOptions.classList.toggle("opacity-60", !state.resizeEnabled);
    resizeOptions.classList.toggle("opacity-100", state.resizeEnabled);
    resizeOptions.setAttribute("aria-disabled", state.resizeEnabled ? "false" : "true");
    resizePreset.disabled = !state.resizeEnabled;
    customWidth.disabled = !state.resizeEnabled;
    customWidthWrap.classList.toggle("hidden", state.resizePreset !== "custom");
    customWidthWrap.classList.toggle("flex", state.resizePreset === "custom");
  }

  /* ---------- Conversion ---------- */

  function targetWidthFor(item) {
    if (!state.resizeEnabled) return 0;
    if (state.resizePreset === "original") return 0;
    if (state.resizePreset === "custom") {
      const n = parseInt(customWidth.value, 10);
      if (!isNaN(n) && n >= 16 && n <= 10000) return n;
      return 0;
    }
    const n = parseInt(state.resizePreset, 10);
    return isNaN(n) ? 0 : n;
  }

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.decoding = "async";
      img.onload = function () {
        resolve({ img: img, url: url });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("Could not read image"));
      };
      img.src = url;
    });
  }

  function canvasToBlob(canvas, mime, qualityValue) {
    return new Promise(function (resolve) {
      try {
        // PNG ignores the quality argument.
        if (mime === "image/png") {
          canvas.toBlob(resolve, mime);
        } else {
          canvas.toBlob(resolve, mime, qualityValue);
        }
      } catch (e) {
        resolve(null);
      }
    });
  }

  async function convertItem(item) {
    const token = ++item.token;
    const fmt = FORMATS[state.format];
    const mime = fmt.mime;
    const q = Math.min(1, Math.max(0.1, state.quality / 100));
    const targetW = targetWidthFor(item);
    const srcW = item.width || item.img.naturalWidth;
    const srcH = item.height || item.img.naturalHeight;

    let outW = srcW;
    let outH = srcH;
    if (targetW > 0 && targetW < srcW) {
      outW = targetW;
      outH = Math.max(1, Math.round((srcH * targetW) / srcW));
    }

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      item.status = "error";
      item.error = "Canvas is not available in this browser.";
      return;
    }
    if (mime === "image/jpeg") {
      // JPG has no transparency: fill with white first.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, outW, outH);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    try {
      ctx.drawImage(item.img, 0, 0, outW, outH);
    } catch (e) {
      item.status = "error";
      item.error = "This image is too large or damaged.";
      return;
    }

    const blob = await canvasToBlob(canvas, mime, q);
    // Free canvas memory right away.
    canvas.width = 0;
    canvas.height = 0;

    if (token !== item.token) return; // A newer conversion replaced this one.

    if (token !== item.token) return;
    if (!blob) {
      item.status = "error";
      item.error = "This browser could not encode the image.";
      return;
    }
    if (!state.items.includes(item)) {
      return;
    }

    if (item.outUrl) URL.revokeObjectURL(item.outUrl);
    item.outBlob = blob;
    item.outUrl = URL.createObjectURL(blob);
    item.outSize = blob.size;
    item.outWidth = outW;
    item.outHeight = outH;
    item.outMime = mime;
    item.status = "done";
  }

  async function reconvertAll() {
    const items = state.items.slice();
    await Promise.all(
      items.map(function (item) {
        if (item.img) return convertItem(item);
      })
    );
    render();
  }

  function scheduleReconvert() {
    clearTimeout(convertTimer);
    convertTimer = setTimeout(function () {
      reconvertAll();
    }, 160);
  }

  /* ---------- Rendering ---------- */

  function badgeHtml(item) {
    if (item.status !== "done" || !item.outSize) return "";
    const pct = Math.round((1 - item.outSize / item.file.size) * 100);
    if (pct > 0) {
      return (
        '<span class="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>' +
        pct + "% saved</span>"
      );
    }
    if (pct === 0) {
      return '<span class="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-300">Same size</span>';
    }
    return (
      '<span class="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">' +
      Math.abs(pct) + "% larger</span>"
    );
  }

  function cardHtml(item) {
    const fmt = FORMATS[state.format];
    const done = item.status === "done";
    const previewSrc = done && item.outUrl ? item.outUrl : item.srcUrl;
    const outLabel = done ? fmt.label : state.format === "jpeg" ? "JPG" : FORMATS[state.format].label;

    if (item.status === "error") {
      return (
        '<article class="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-500/30 dark:bg-rose-500/5">' +
        '<p class="truncate text-sm font-semibold text-slate-900 dark:text-white">' + escapeHtml(item.name) + "</p>" +
        '<p class="mt-1 text-sm text-rose-600 dark:text-rose-400">' + escapeHtml(item.error || "Could not convert this file.") + "</p>" +
        "</article>"
      );
    }

    return (
      '<article data-card="' + item.id + '" class="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 transition-colors hover:border-indigo-200 sm:p-4 dark:border-slate-700/60 dark:bg-slate-900/40 dark:hover:border-indigo-500/40">' +
        '<div class="flex items-start gap-3">' +
          '<div class="checker relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">' +
            '<img src="' + previewSrc + '" alt="Preview of ' + escapeHtml(item.name) + '" class="h-full w-full object-contain" loading="lazy" decoding="async" />' +
          "</div>" +
          '<div class="min-w-0 flex-1">' +
            '<p class="truncate text-sm font-semibold text-slate-900 dark:text-white" title="' + escapeHtml(item.name) + '">' + escapeHtml(item.name) + "</p>" +
            '<p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">' +
              escapeHtml(item.srcFormat) + " · " + item.width + "×" + item.height + " px" +
            "</p>" +
            '<div class="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">' +
              '<span class="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-slate-700 dark:bg-slate-700 dark:text-slate-200">' + escapeHtml(item.srcFormat) + "</span>" +
              '<svg class="text-slate-400" xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>' +
              '<span class="rounded-md bg-indigo-100 px-1.5 py-0.5 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">' + outLabel + "</span>" +
              badgeHtml(item) +
            "</div>" +
          "</div>" +
        "</div>" +
        '<div class="mt-3 grid grid-cols-2 gap-2 text-xs">' +
          '<div class="rounded-xl border border-slate-200/80 bg-white px-3 py-2 dark:border-slate-700/60 dark:bg-slate-800/60">' +
            '<p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Original</p>' +
            '<p class="mt-0.5 font-bold text-slate-800 dark:text-slate-100">' + formatBytes(item.file.size) + "</p>" +
          "</div>" +
          '<div class="rounded-xl border border-indigo-200/70 bg-indigo-50/60 px-3 py-2 dark:border-indigo-500/30 dark:bg-indigo-500/10">' +
            '<p class="text-[10px] font-semibold uppercase tracking-wider text-indigo-500 dark:text-indigo-300">Converted</p>' +
            '<p class="mt-0.5 font-bold text-indigo-800 dark:text-indigo-100" data-out-size="' + item.id + '">' +
              (done ? formatBytes(item.outSize) : "Converting…") +
            "</p>" +
            (done ? '<p class="mt-0.5 text-[10px] font-medium text-indigo-600/80 dark:text-indigo-300/80">' + item.outWidth + "×" + item.outHeight + " px</p>" : "") +
          "</div>" +
        "</div>" +
        '<button type="button" data-download="' + item.id + '" class="btn-primary mt-3 w-full"' + (done ? "" : " disabled") + ">" +
          '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>' +
          (done ? "Download " + outLabel : "Converting…") +
        "</button>" +
      "</article>"
    );
  }

  function renderSummary() {
    const done = state.items.filter(function (i) { return i.status === "done"; });
    const totalOrig = done.reduce(function (s, i) { return s + i.file.size; }, 0);
    const totalOut = done.reduce(function (s, i) { return s + i.outSize; }, 0);
    const converting = state.items.some(function (i) { return i.status !== "done" && i.status !== "error"; });
    const parts = [state.items.length + (state.items.length === 1 ? " image" : " images")];
    if (done.length) {
      parts.push(formatBytes(totalOrig) + " → " + formatBytes(totalOut));
      if (totalOrig > 0) {
        const pct = Math.round((1 - totalOut / totalOrig) * 100);
        parts.push(pct >= 0 ? pct + "% smaller overall" : Math.abs(pct) + "% larger overall");
      }
    }
    if (converting) parts.push("Converting…");
    summary.textContent = parts.join(" · ");
  }

  function render() {
    const hasItems = state.items.length > 0;
    resultsSection.classList.toggle("hidden", !hasItems);
    if (!hasItems) {
      resultsGrid.innerHTML = "";
      renderedIds.clear();
      summary.textContent = "";
      downloadAllBtn.disabled = true;
      setHint(DEFAULT_HINT);
      syncControls();
      return;
    }

    const newIds = state.items
      .filter(function (item) { return !renderedIds.has(item.id); })
      .map(function (item) { return String(item.id); });
    state.items.forEach(function (item) { renderedIds.add(item.id); });

    resultsGrid.innerHTML = state.items.map(cardHtml).join("");

    newIds.forEach(function (id) {
      const el = resultsGrid.querySelector('[data-card="' + id + '"]');
      if (el) el.classList.add("animate-fade-up");
    });

    downloadAllBtn.disabled = state.items.length === 0;
    setHint("Processed locally in your browser. Nothing was uploaded.");
    renderSummary();
    syncControls();
  }

  /* ---------- Adding files ---------- */

  async function addFiles(fileList) {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;

    const rooms = MAX_FILES - state.items.length;
    if (rooms <= 0) {
      showToast("You have reached the limit of " + MAX_FILES + " images. Clear some and try again.");
      return;
    }

    const skippedType = [];
    let accepted = [];
    incoming.forEach(function (file) {
      const isImage = ACCEPTED.indexOf((file.type || "").toLowerCase()) !== -1;
      if (isImage) accepted.push(file);
      else skippedType.push(file.name);
    });

    if (accepted.length > rooms) {
      showToast("Only " + rooms + " more image" + (rooms === 1 ? "" : "s") + " can be added.");
      accepted = accepted.slice(0, rooms);
    }
    if (skippedType.length) {
      showToast(
        "Skipped " + skippedType.length + " unsupported file" + (skippedType.length === 1 ? "" : "s") + ". Use PNG, JPG, or WebP."
      );
    }
    if (!accepted.length) return;

    const newItems = [];
    await Promise.all(
      accepted.map(async function (file) {
        const item = {
          id: nextId++,
          file: file,
          name: file.name,
          srcFormat: sourceFormatLabel(file),
          width: 0,
          height: 0,
          img: null,
          srcUrl: "",
          token: 0,
          status: "loading",
          outBlob: null,
          outUrl: "",
          outSize: 0,
          outWidth: 0,
          outHeight: 0,
          outMime: "",
          error: "",
        };
        try {
          const loaded = await loadImage(file);
          item.img = loaded.img;
          item.srcUrl = loaded.url;
          item.width = loaded.img.naturalWidth;
          item.height = loaded.img.naturalHeight;
          newItems.push(item);
        } catch (e) {
          URL.revokeObjectURL(item.srcUrl);
          showToast('Could not read "' + file.name + '". The file may be damaged.');
        }
      })
    );

    if (!newItems.length) return;

    // Keep the order users picked, not the order promises resolved.
    newItems.sort(function (a, b) {
      return accepted.indexOf(a.file) - accepted.indexOf(b.file);
    });
    state.items = state.items.concat(newItems);
    render();

    // Convert the new items in parallel.
    await Promise.all(newItems.map(function (item) { return convertItem(item); }));
    render();
  }

  /* ---------- Download ---------- */

  function downloadItem(item) {
    if (!item || item.status !== "done" || !item.outUrl) return;
    const fmt = FORMATS[state.format];
    const a = document.createElement("a");
    a.href = item.outUrl;
    a.download = baseName(item.name) + "." + fmt.ext;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function downloadAll() {
    const done = state.items.filter(function (i) { return i.status === "done" && i.outUrl; });
    if (!done.length) return;
    done.forEach(function (item, idx) {
      setTimeout(function () { downloadItem(item); }, idx * 180);
    });
    showToast("Downloading " + done.length + " file" + (done.length === 1 ? "" : "s") + "…");
  }

  function clearAll() {
    state.items.forEach(function (item) {
      item.token++;
      if (item.srcUrl) URL.revokeObjectURL(item.srcUrl);
      if (item.outUrl) URL.revokeObjectURL(item.outUrl);
    });
    state.items = [];
    renderedIds.clear();
    render();
    showToast("All images cleared.");
  }

  /* ---------- Events ---------- */

  function openPicker() {
    fileInput.value = "";
    fileInput.click();
  }

  dropzone.addEventListener("click", function (e) {
    if (e.target === fileInput) return;
    openPicker();
  });
  dropzone.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openPicker();
    }
  });
  fileInput.addEventListener("change", function () {
    addFiles(fileInput.files);
    fileInput.value = "";
  });

  // Drag and drop with a counter so child elements do not flicker the state.
  let dragDepth = 0;
  function setDrag(on) {
    dropzone.classList.toggle("border-indigo-500", on);
    dropzone.classList.toggle("bg-indigo-50/70", on);
    dropzone.classList.toggle("shadow-glow", on);
    dropzone.classList.toggle("dark:border-indigo-400", on);
    dropzone.classList.toggle("dark:bg-indigo-500/10", on);
  }
  dropzone.addEventListener("dragenter", function (e) {
    e.preventDefault();
    dragDepth++;
    setDrag(true);
  });
  dropzone.addEventListener("dragover", function (e) {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  });
  dropzone.addEventListener("dragleave", function (e) {
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) setDrag(false);
  });
  dropzone.addEventListener("drop", function (e) {
    e.preventDefault();
    dragDepth = 0;
    setDrag(false);
    if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files);
  });
  // Stop the browser from navigating away when a file lands outside the dropzone.
  ["dragover", "drop"].forEach(function (evt) {
    window.addEventListener(evt, function (e) {
      if (!dropzone.contains(e.target)) e.preventDefault();
    });
  });

  formatGroup.addEventListener("click", function (e) {
    const btn = e.target.closest("[data-format]");
    if (!btn) return;
    const next = btn.dataset.format;
    if (!FORMATS[next] || next === state.format) return;
    if (next === "webp" && !webpSupported) {
      showToast("This browser cannot create WebP files. Try JPG or PNG.");
      return;
    }
    state.format = next;
    syncControls();
    reconvertAll();
  });

  formatGroup.addEventListener("keydown", function (e) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const keys = ["png", "jpeg", "webp"];
    const idx = keys.indexOf(state.format);
    const nextIdx = (idx + (e.key === "ArrowRight" ? 1 : -1) + keys.length) % keys.length;
    const btn = formatGroup.querySelector('[data-format="' + keys[nextIdx] + '"]');
    if (btn) {
      btn.click();
      btn.focus();
    }
  });

  quality.addEventListener("input", function () {
    state.quality = Number(quality.value);
    updateSliderFill();
    if (state.format !== "png") scheduleReconvert();
  });

  resizeToggle.addEventListener("click", function () {
    state.resizeEnabled = !state.resizeEnabled;
    syncControls();
    if (state.items.length) reconvertAll();
  });

  resizePreset.addEventListener("change", function () {
    state.resizePreset = resizePreset.value;
    syncControls();
    if (state.resizePreset === "custom") customWidth.focus();
    if (state.items.length) reconvertAll();
  });

  customWidth.addEventListener("input", function () {
    clearTimeout(widthTimer);
    widthTimer = setTimeout(function () {
      const n = parseInt(customWidth.value, 10);
      if (!isNaN(n) && n > 10000) customWidth.value = "10000";
      if (state.items.length) reconvertAll();
    }, 260);
  });
  customWidth.addEventListener("change", function () {
    const n = parseInt(customWidth.value, 10);
    if (!isNaN(n)) {
      const clamped = Math.min(10000, Math.max(16, n));
      customWidth.value = String(clamped);
    }
    if (state.items.length) reconvertAll();
  });

  resultsGrid.addEventListener("click", function (e) {
    const btn = e.target.closest("[data-download]");
    if (!btn) return;
    const id = Number(btn.getAttribute("data-download"));
    const item = state.items.find(function (i) { return i.id === id; });
    downloadItem(item);
  });

  downloadAllBtn.addEventListener("click", downloadAll);
  clearAllBtn.addEventListener("click", clearAll);
  addMoreBtn.addEventListener("click", openPicker);

  /* ---------- Init ---------- */

  $("year").textContent = String(new Date().getFullYear());
  quality.value = String(state.quality);
  updateSliderFill();
  resizePreset.value = state.resizePreset;
  applyTheme(document.documentElement.classList.contains("dark"));
  syncControls();
  setHint(DEFAULT_HINT);
})();
