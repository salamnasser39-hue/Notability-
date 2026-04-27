/**
 * InkNote PWA — Main Application Logic
 * Notability-inspired PDF annotation app
 * Uses Fabric.js + PDF.js
 */

'use strict';

// ── Service Worker Registration ───────────────────────────
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('service-worker.js')
      .then(r => console.log('[SW] Registered:', r.scope))
      .catch(e => console.warn('[SW] Failed:', e));
  });
}

// ── Config ────────────────────────────────────────────────
pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

const COLORS = [
  '#1c1c1e','#636366','#aeaeb2','#ffffff',
  '#ff3b30','#ff6b35','#ff9500','#ffcc00',
  '#34c759','#30d158','#00c7be','#32ade6',
  '#007aff','#5856d6','#af52de','#ff2d55',
  '#a2845e','#6ac4dc','#ffd60a','#bf5af2',
  '#ff6961','#ffb347','#87ceeb','#98fb98',
];

// ── State ─────────────────────────────────────────────────
const state = {
  tool: 'pen',
  penColor: '#1c1c1e',
  hlColor: '#ffcc00',
  penSize: 6,
  hlSize: 18,
  opacity: 1,
  pdfDoc: null,
  currentPage: 1,
  totalPages: 0,
  pageCanvases: {},   // pageNum -> array of fabric objects JSON
  fabricCanvas: null,
  undoStack: [],
  redoStack: [],
  isDrawing: false,
  activePopover: null,
};

// ── DOM References ────────────────────────────────────────
const $ = id => document.getElementById(id);
const splash       = $('splash');
const app          = $('app');
const pdfLayer     = $('pdf-layer');
const fabricEl     = $('fabric-canvas');
const canvasWrapper= $('canvas-wrapper');
const sidebar      = $('sidebar');
const thumbsList   = $('thumbnails-list');
const pageInfo     = $('page-info');
const emptyState   = $('empty-state');
const toolPopover  = $('tool-popover');
const lassoToolbar = $('lasso-toolbar');
const opacitySlider= $('opacity-slider');
const opacitySection=$('opacity-section');
const toast        = $('toast');

// ── Splash ────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    splash.classList.add('fade-out');
    setTimeout(() => {
      splash.style.display = 'none';
      app.classList.remove('hidden');
      initFabric();
      bindEvents();
      initColorGrid();
      updateToolDots();
    }, 600);
  }, 1200);
});

// ── Fabric.js Canvas Init ─────────────────────────────────
function initFabric() {
  const W = canvasWrapper.clientWidth || 794;
  const H = canvasWrapper.clientHeight || 1123;

  // A4 default size
  const defaultW = 794, defaultH = 1123;

  pdfLayer.width  = defaultW;
  pdfLayer.height = defaultH;
  fabricEl.width  = defaultW;
  fabricEl.height = defaultH;

  state.fabricCanvas = new fabric.Canvas('fabric-canvas', {
    isDrawingMode: true,
    selection: true,
    preserveObjectStacking: true,
    enableRetinaScaling: true,
  });

  fitCanvasToScreen(defaultW, defaultH);
  applyTool(state.tool);

  // Object modified → push to undo
  state.fabricCanvas.on('object:added', saveUndoState);
  state.fabricCanvas.on('object:modified', saveUndoState);
  state.fabricCanvas.on('object:removed', saveUndoState);

  // Selection events
  state.fabricCanvas.on('selection:created', showLassoToolbar);
  state.fabricCanvas.on('selection:updated', showLassoToolbar);
  state.fabricCanvas.on('selection:cleared', hideLassoToolbar);
}

function fitCanvasToScreen(W, H) {
  const area = document.getElementById('canvas-area');
  const aW = area.clientWidth - 40;
  const aH = area.clientHeight - 80;
  const scale = Math.min(aW / W, aH / H, 1);

  canvasWrapper.style.width  = (W * scale) + 'px';
  canvasWrapper.style.height = (H * scale) + 'px';

  pdfLayer.style.width  = '100%';
  pdfLayer.style.height = '100%';
  fabricEl.style.width  = '100%';
  fabricEl.style.height = '100%';

  if (state.fabricCanvas) {
    state.fabricCanvas.setZoom(scale);
    state.fabricCanvas.setWidth(W * scale);
    state.fabricCanvas.setHeight(H * scale);
  }
}

// ── Tool Application ──────────────────────────────────────
function applyTool(tool) {
  const fc = state.fabricCanvas;
  if (!fc) return;

  hideLassoToolbar();
  fc.isDrawingMode = false;
  fc.selection = false;
  fc.discardActiveObject();

  switch (tool) {
    case 'pen':
      fc.isDrawingMode = true;
      fc.freeDrawingBrush = new fabric.PencilBrush(fc);
      fc.freeDrawingBrush.color = hexToRgba(state.penColor, state.opacity);
      fc.freeDrawingBrush.width = state.penSize;
      fc.freeDrawingBrush.decimate = 2;
      fabricEl.style.cursor = 'crosshair';
      break;

    case 'highlighter':
      fc.isDrawingMode = true;
      fc.freeDrawingBrush = new fabric.PencilBrush(fc);
      fc.freeDrawingBrush.color = hexToRgba(state.hlColor, 0.35);
      fc.freeDrawingBrush.width = state.hlSize;
      fc.freeDrawingBrush.decimate = 1;
      fabricEl.style.cursor = 'crosshair';
      // Make highlighter lines render below other objects
      fc.on('path:created', e => {
        e.path.globalCompositeOperation = 'multiply';
        e.path.selectable = false;
        fc.sendToBack(e.path);
      });
      break;

    case 'eraser':
      fc.isDrawingMode = true;
      fc.freeDrawingBrush = new EraserBrush(fc);
      fabricEl.style.cursor = 'cell';
      break;

    case 'lasso':
      fc.isDrawingMode = false;
      fc.selection = true;
      fabricEl.style.cursor = 'default';
      // Make all objects selectable
      fc.getObjects().forEach(o => o.set({ selectable: true, evented: true }));
      fc.requestRenderAll();
      break;

    case 'pointer':
      fc.isDrawingMode = false;
      fc.selection = false;
      fabricEl.style.cursor = 'default';
      break;
  }
}

// ── Custom Eraser Brush ───────────────────────────────────
class EraserBrush extends fabric.BaseBrush {
  constructor(canvas) {
    super(canvas);
    this.width = 20;
    this._points = [];
  }

  onMouseDown(pointer) { this._points = [pointer]; }

  onMouseMove(pointer) {
    this._points.push(pointer);
    this._erase(pointer);
  }

  onMouseUp() { this._points = []; }

  _erase(pointer) {
    const fc = this.canvas;
    const objs = fc.getObjects();
    const eraserR = this.width / 2;
    const toRemove = [];

    objs.forEach(obj => {
      if (!obj.path && obj.type !== 'path') return;
      const bounds = obj.getBoundingRect(true, true);
      if (
        pointer.x > bounds.left - eraserR &&
        pointer.x < bounds.left + bounds.width + eraserR &&
        pointer.y > bounds.top - eraserR &&
        pointer.y < bounds.top + bounds.height + eraserR
      ) {
        toRemove.push(obj);
      }
    });

    toRemove.forEach(o => fc.remove(o));
    if (toRemove.length) fc.requestRenderAll();
  }
}

// ── PDF Handling ──────────────────────────────────────────
async function loadPDF(file) {
  showLoading('جاري تحميل الملف...');
  try {
    const buffer = await file.arrayBuffer();
    state.pdfDoc = await pdfjsLib.getDocument({ data: buffer }).promise;
    state.totalPages = state.pdfDoc.numPages;
    state.currentPage = 1;
    state.pageCanvases = {};

    emptyState.style.display = 'none';
    await renderPage(state.currentPage);
    buildThumbnails();
    showToast(`✓ تم تحميل الملف (${state.totalPages} صفحة)`);
  } catch (err) {
    console.error(err);
    showToast('✗ خطأ في تحميل الملف');
  } finally {
    hideLoading();
  }
}

async function renderPage(pageNum) {
  if (!state.pdfDoc) return;
  saveCurrentPageState();

  showLoading('جاري العرض...');
  try {
    const page   = await state.pdfDoc.getPage(pageNum);
    const scale  = 1.5;
    const vp     = page.getViewport({ scale });

    pdfLayer.width  = vp.width;
    pdfLayer.height = vp.height;

    await page.render({ canvasContext: pdfLayer.getContext('2d'), viewport: vp }).promise;

    // Resize fabric canvas
    fabricEl.width  = vp.width;
    fabricEl.height = vp.height;

    fitCanvasToScreen(vp.width, vp.height);

    // Restore saved annotations for this page
    state.fabricCanvas.clear();
    if (state.pageCanvases[pageNum]) {
      await new Promise(resolve => {
        state.fabricCanvas.loadFromJSON(
          state.pageCanvases[pageNum],
          () => { state.fabricCanvas.requestRenderAll(); resolve(); }
        );
      });
    }

    pageInfo.textContent = `${pageNum} / ${state.totalPages}`;
    $('btn-prev').disabled = pageNum <= 1;
    $('btn-next').disabled = pageNum >= state.totalPages;

    // Update sidebar active thumb
    document.querySelectorAll('.thumb-item').forEach((el, i) => {
      el.classList.toggle('active', i + 1 === pageNum);
    });

  } finally {
    hideLoading();
  }
}

function saveCurrentPageState() {
  if (!state.fabricCanvas) return;
  state.pageCanvases[state.currentPage] = state.fabricCanvas.toJSON();
}

// ── Thumbnails ────────────────────────────────────────────
async function buildThumbnails() {
  thumbsList.innerHTML = '';
  for (let i = 1; i <= state.totalPages; i++) {
    const item = document.createElement('div');
    item.className = 'thumb-item' + (i === state.currentPage ? ' active' : '');
    item.dataset.page = i;

    const thumbCanvas = document.createElement('canvas');
    item.appendChild(thumbCanvas);

    const label = document.createElement('div');
    label.className = 'thumb-label';
    label.textContent = `صفحة ${i}`;
    item.appendChild(label);

    thumbsList.appendChild(item);

    // Render thumbnail async
    renderThumb(i, thumbCanvas);

    item.addEventListener('click', async () => {
      state.currentPage = i;
      await renderPage(i);
    });
  }
}

async function renderThumb(pageNum, canvas) {
  try {
    const page = await state.pdfDoc.getPage(pageNum);
    const vp   = page.getViewport({ scale: 0.2 });
    canvas.width  = vp.width;
    canvas.height = vp.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
  } catch (e) {}
}

// ── Undo / Redo ───────────────────────────────────────────
let _undoSaving = false;
function saveUndoState() {
  if (_undoSaving) return;
  _undoSaving = true;
  setTimeout(() => {
    state.undoStack.push(state.fabricCanvas.toJSON());
    if (state.undoStack.length > 50) state.undoStack.shift();
    state.redoStack = [];
    _undoSaving = false;
  }, 100);
}

function undo() {
  if (state.undoStack.length < 2) return;
  state.redoStack.push(state.undoStack.pop());
  const prev = state.undoStack[state.undoStack.length - 1];
  _undoSaving = true;
  state.fabricCanvas.loadFromJSON(prev, () => {
    state.fabricCanvas.requestRenderAll();
    _undoSaving = false;
  });
}

function redo() {
  if (!state.redoStack.length) return;
  const next = state.redoStack.pop();
  state.undoStack.push(next);
  _undoSaving = true;
  state.fabricCanvas.loadFromJSON(next, () => {
    state.fabricCanvas.requestRenderAll();
    _undoSaving = false;
  });
}

// ── Export PDF ────────────────────────────────────────────
async function exportPDF() {
  if (!state.pdfDoc) {
    showToast('لا يوجد ملف PDF للتصدير');
    return;
  }
  showLoading('جاري التصدير...');
  saveCurrentPageState();

  try {
    const originalPages = [];
    for (let i = 1; i <= state.totalPages; i++) {
      originalPages.push(i);
    }

    // Create combined canvases for each page
    const exportCanvases = [];
    for (let i = 1; i <= state.totalPages; i++) {
      const page = await state.pdfDoc.getPage(i);
      const scale = 1.5;
      const vp = page.getViewport({ scale });

      const exportCanvas = document.createElement('canvas');
      exportCanvas.width  = vp.width;
      exportCanvas.height = vp.height;
      const ctx = exportCanvas.getContext('2d');

      // Draw PDF
      await page.render({ canvasContext: ctx, viewport: vp }).promise;

      // Draw annotations
      if (state.pageCanvases[i]) {
        const fc = new fabric.StaticCanvas(null, { width: vp.width, height: vp.height });
        await new Promise(resolve => {
          fc.loadFromJSON(state.pageCanvases[i], () => {
            fc.requestRenderAll();
            ctx.drawImage(fc.getElement(), 0, 0);
            fc.dispose();
            resolve();
          });
        });
      }

      exportCanvases.push(exportCanvas);
    }

    // Build a simple multi-page PDF using canvas data URLs
    // (jsPDF not available; use printable HTML instead)
    const printWindow = window.open('', '_blank');
    const imgs = exportCanvases.map(c => c.toDataURL('image/jpeg', 0.92));
    const html = `<!DOCTYPE html><html><head><style>
      *{margin:0;padding:0;box-sizing:border-box;}
      body{background:#888;}
      .page{display:block;margin:10px auto;max-width:100%;}
      @media print{body{background:white;}.page{margin:0;page-break-after:always;}}
    </style></head><body>
    ${imgs.map(src => `<img class="page" src="${src}" />`).join('')}
    <script>window.onload=()=>setTimeout(()=>window.print(),300);<\/script>
    </body></html>`;
    printWindow.document.write(html);
    printWindow.document.close();

    showToast('✓ جاري فتح نافذة الطباعة / الحفظ');
  } catch (err) {
    console.error(err);
    showToast('✗ حدث خطأ أثناء التصدير');
  } finally {
    hideLoading();
  }
}

// ── Color Grid Init ───────────────────────────────────────
function initColorGrid() {
  const grid = $('color-grid');
  grid.innerHTML = '';
  COLORS.forEach(color => {
    const btn = document.createElement('button');
    btn.className = 'color-btn';
    btn.style.background = color;
    btn.dataset.color = color;
    if (color === '#ffffff') btn.style.border = '2px solid #e0e0e0';
    btn.addEventListener('click', () => selectColor(color));
    grid.appendChild(btn);
  });
  updateColorGrid();
}

function updateColorGrid() {
  const current = state.tool === 'highlighter' ? state.hlColor : state.penColor;
  document.querySelectorAll('.color-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.color === current);
  });
}

function selectColor(color) {
  if (state.tool === 'highlighter') {
    state.hlColor = color;
  } else {
    state.penColor = color;
  }
  updateColorGrid();
  updateToolDots();
  applyTool(state.tool);
}

function updateToolDots() {
  const penDot = $('pen-dot');
  const hlDot  = $('hl-dot');
  if (penDot) penDot.style.background = state.penColor;
  if (hlDot)  hlDot.style.background  = state.hlColor;
}

// ── Popover ───────────────────────────────────────────────
function showPopover(anchorEl) {
  const rect = anchorEl.getBoundingClientRect();
  toolPopover.classList.remove('hidden');

  // Show/hide opacity for highlighter
  opacitySection.style.display = state.tool === 'pen' ? 'block' : 'none';

  // Opacity slider
  const currentOpacity = state.tool === 'highlighter' ? 35 : Math.round(state.opacity * 100);
  opacitySlider.value = currentOpacity;
  updateSliderBg(opacitySlider);

  // Stroke size
  document.querySelectorAll('.stroke-btn').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.size) ===
      (state.tool === 'highlighter' ? state.hlSize : state.penSize));
  });

  updateColorGrid();

  // Position below the button
  const popW = 210;
  let left = rect.left + rect.width / 2 - popW / 2;
  left = Math.max(8, Math.min(left, window.innerWidth - popW - 8));
  const top = rect.bottom + 8;

  toolPopover.style.left  = left + 'px';
  toolPopover.style.top   = top + 'px';
  toolPopover.style.width = popW + 'px';

  // Arrow position
  const arrow = toolPopover.querySelector('.popover-arrow');
  const arrowLeft = (rect.left + rect.width / 2) - left;
  arrow.style.left = Math.max(12, Math.min(arrowLeft, popW - 12)) + 'px';
  arrow.style.transform = 'translateX(-50%) rotate(45deg)';

  state.activePopover = anchorEl;
}

function hidePopover() {
  toolPopover.classList.add('hidden');
  state.activePopover = null;
}

// ── Lasso Toolbar ─────────────────────────────────────────
function showLassoToolbar() {
  if (state.tool === 'lasso') lassoToolbar.classList.remove('hidden');
}
function hideLassoToolbar() { lassoToolbar.classList.add('hidden'); }

// ── Event Bindings ────────────────────────────────────────
function bindEvents() {

  // Tool buttons
  document.querySelectorAll('.tb-tool').forEach(btn => {
    btn.addEventListener('click', e => {
      const tool = btn.dataset.tool;
      const wasActive = btn.classList.contains('active');

      // If clicking already-active pen/highlighter → show popover
      if (wasActive && (tool === 'pen' || tool === 'highlighter')) {
        if (state.activePopover === btn) {
          hidePopover();
        } else {
          showPopover(btn);
        }
        return;
      }

      document.querySelectorAll('.tb-tool').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.tool = tool;

      // Pen & highlighter show popover on switch
      if (tool === 'pen' || tool === 'highlighter') {
        showPopover(btn);
      } else {
        hidePopover();
      }

      applyTool(tool);
      e.stopPropagation();
    });
  });

  // Click outside → close popover
  document.addEventListener('click', e => {
    if (!toolPopover.contains(e.target) &&
        !e.target.closest('.tb-tool')) {
      hidePopover();
    }
  });

  // Sidebar
  $('btn-sidebar').addEventListener('click', () => {
    sidebar.classList.toggle('collapsed');
  });
  $('btn-close-sidebar').addEventListener('click', () => {
    sidebar.classList.add('collapsed');
  });

  // PDF upload
  $('btn-upload').addEventListener('click', () => $('pdf-input').click());
  $('btn-upload-cta').addEventListener('click', () => $('pdf-input').click());
  $('pdf-input').addEventListener('change', e => {
    const file = e.target.files[0];
    if (file) loadPDF(file);
    e.target.value = '';
  });

  // New blank page
  $('btn-new-blank').addEventListener('click', () => {
    emptyState.style.display = 'none';
    state.fabricCanvas.clear();
    initFabric();
    fitCanvasToScreen(794, 1123);
    showToast('صفحة جديدة فارغة');
  });

  // Page navigation
  $('btn-prev').addEventListener('click', async () => {
    if (state.currentPage > 1) {
      state.currentPage--;
      await renderPage(state.currentPage);
    }
  });
  $('btn-next').addEventListener('click', async () => {
    if (state.currentPage < state.totalPages) {
      state.currentPage++;
      await renderPage(state.currentPage);
    }
  });

  // Undo/Redo
  $('btn-undo').addEventListener('click', undo);
  $('btn-redo').addEventListener('click', redo);

  // Export
  $('btn-export').addEventListener('click', exportPDF);

  // Stroke size
  document.querySelectorAll('.stroke-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const size = parseInt(btn.dataset.size);
      if (state.tool === 'highlighter') {
        state.hlSize = size * 2;
      } else {
        state.penSize = size;
      }
      document.querySelectorAll('.stroke-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      applyTool(state.tool);
    });
  });

  // Opacity slider
  opacitySlider.addEventListener('input', e => {
    const val = parseInt(e.target.value);
    state.opacity = val / 100;
    updateSliderBg(e.target);
    applyTool(state.tool);
  });

  // Lasso actions
  $('lasso-delete').addEventListener('click', () => {
    const active = state.fabricCanvas.getActiveObjects();
    if (active.length) {
      active.forEach(o => state.fabricCanvas.remove(o));
      state.fabricCanvas.discardActiveObject();
      state.fabricCanvas.requestRenderAll();
    }
    hideLassoToolbar();
  });
  $('lasso-copy').addEventListener('click', () => {
    const active = state.fabricCanvas.getActiveObject();
    if (!active) return;
    active.clone(cloned => {
      cloned.set({ left: cloned.left + 20, top: cloned.top + 20 });
      state.fabricCanvas.add(cloned);
      state.fabricCanvas.setActiveObject(cloned);
      state.fabricCanvas.requestRenderAll();
    });
    showToast('تم النسخ');
  });
  $('lasso-deselect').addEventListener('click', () => {
    state.fabricCanvas.discardActiveObject();
    state.fabricCanvas.requestRenderAll();
    hideLassoToolbar();
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey) {
      if (e.key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      if (e.key === 'y') { e.preventDefault(); redo(); }
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      const active = state.fabricCanvas?.getActiveObjects();
      if (active?.length) {
        active.forEach(o => state.fabricCanvas.remove(o));
        state.fabricCanvas.discardActiveObject();
        state.fabricCanvas.requestRenderAll();
      }
    }
    // Tool shortcuts
    if (!e.ctrlKey && !e.metaKey) {
      const map = { 'p': 'pen', 'h': 'highlighter', 'e': 'eraser', 'l': 'lasso' };
      if (map[e.key]) {
        const tool = map[e.key];
        document.querySelectorAll('.tb-tool').forEach(b => b.classList.remove('active'));
        document.querySelector(`[data-tool="${tool}"]`)?.classList.add('active');
        state.tool = tool;
        applyTool(tool);
      }
    }
  });

  // Window resize
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.pdfDoc) {
        renderPage(state.currentPage);
      } else {
        fitCanvasToScreen(794, 1123);
      }
    }, 200);
  });

  // Touch: prevent default scroll on canvas
  fabricEl.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  fabricEl.addEventListener('touchmove',  e => e.preventDefault(), { passive: false });
}

// ── Helpers ───────────────────────────────────────────────
function hexToRgba(hex, alpha = 1) {
  hex = hex.replace('#', '');
  if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
  const r = parseInt(hex.slice(0,2), 16);
  const g = parseInt(hex.slice(2,4), 16);
  const b = parseInt(hex.slice(4,6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function updateSliderBg(el) {
  const pct = ((el.value - el.min) / (el.max - el.min)) * 100;
  el.style.setProperty('--val', pct + '%');
}

let _toastTimer;
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

let _loadingEl = null;
function showLoading(msg = 'جاري التحميل...') {
  if (_loadingEl) return;
  _loadingEl = document.createElement('div');
  _loadingEl.id = 'loading';
  _loadingEl.innerHTML = `<div class="spinner"></div><p style="color:#5856d6;font-family:var(--font)">${msg}</p>`;
  document.body.appendChild(_loadingEl);
}
function hideLoading() {
  if (_loadingEl) { _loadingEl.remove(); _loadingEl = null; }
}
