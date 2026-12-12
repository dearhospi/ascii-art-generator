const CHARSETS = {
  default: "@%#*+=-:. ",
  dense: "$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,\"^`'. ",
  blocks: "█▓▒░ ",
  simple: " .:-=+*#%@"
};

let img = null;
let debounceTimer = null;
let lastAsciiData = null;

function debounce(fn, ms){ let t; return (...a)=>{ clearTimeout(t); t=setTimeout(()=>fn(...a),ms); }; }
const scheduleGen = debounce(gen, 200);

const $ = id => document.getElementById(id);


// font
const savedFont = localStorage.getItem('font');
if (savedFont) $('font').value = savedFont;
$('font').addEventListener('change', () => {
  localStorage.setItem('font', $('font').value);
  $('ascii').style.fontFamily = $('font').value;
  scheduleGen();
});

// drop
const drop = $('drop');
const fileInput = $('file');
drop.addEventListener('click', () => fileInput.click());
drop.addEventListener('dragover', e => { e.preventDefault(); drop.style.borderColor='#7dd3fc'; });
drop.addEventListener('dragleave', () => drop.style.borderColor='');
drop.addEventListener('drop', e => { e.preventDefault(); drop.style.borderColor=''; const f=e.dataTransfer.files[0]; if(f) loadFile(f); });
fileInput.addEventListener('change', e => { if(e.target.files[0]) loadFile(e.target.files[0]); });

function loadFile(f){
  const r = new FileReader();
  r.onload = ev => {
    if (f.type.startsWith('video/')) { alert('Видео пока не поддерживается в этом билде'); return; }
    const i = new Image();
    i.onload = () => { img = i; drop.textContent = f.name + ' (' + i.width + 'x' + i.height + ')'; scheduleGen(); };
    i.src = ev.target.result;
  };
  r.readAsDataURL(f);
}

// sliders value display
function bindSlider(id, numId, scale) {
  const el = $(id);
  const num = $(numId);
  // slider -> number
  el.addEventListener('input', () => {
    let v = el.value;
    if (scale) v = (v / scale).toFixed(2);
    if (num) num.value = v;
    scheduleGen();
  });
  // number -> slider
  if (num) num.addEventListener('input', () => {
    let v = parseFloat(num.value);
    if (isNaN(v)) return;
    if (scale) v = Math.round(v * scale);
    el.value = v;
    scheduleGen();
  });
}
bindSlider('width','widthN');
bindSlider('scaleX','scaleXN',100);
bindSlider('scaleY','scaleYN',100);
bindSlider('aspectRatio','aspectRatioN',10);
bindSlider('gamma','gammaN',10);
bindSlider('contrast','contrastN');


$('charset').addEventListener('change', () => {
  $('customRampWrap').style.display = $('charset').value === 'custom' ? 'block' : 'none';
  scheduleGen();
});
$('customRamp').addEventListener('input', scheduleGen);
$('invert').addEventListener('change', scheduleGen);
$('color').addEventListener('change', scheduleGen);

// presets
document.querySelectorAll('.presets button').forEach(b => {
  b.addEventListener('click', () => {
    const p = b.dataset.preset;
    if (p === 'detail') { $('width').value=200; $('scaleX').value=100; $('scaleY').value=100; $('aspectRatio').value=20; $('gamma').value=10; $('contrast').value=20; $('charset').value='dense'; }
    if (p === 'minimal') { $('width').value=60; $('scaleX').value=100; $('scaleY').value=100; $('aspectRatio').value=20; $('gamma').value=10; $('contrast').value=0; $('charset').value='simple'; }
    if (p === 'retro') { $('width').value=100; $('scaleX').value=100; $('scaleY').value=100; $('aspectRatio').value=22; $('gamma').value=8; $('contrast').value=30; $('charset').value='blocks'; }
    if (p === 'matrix') { $('width').value=120; $('scaleX').value=100; $('scaleY').value=100; $('aspectRatio').value=20; $('gamma').value=12; $('contrast').value=40; $('charset').value='custom'; $('customRamp').value='01'; $('customRampWrap').style.display='block'; }
    // update displays
    ['width','scaleX','scaleY','aspectRatio','gamma','contrast'].forEach(id=>{ const ev=new Event('input'); $(id).dispatchEvent(ev); });
    scheduleGen();
  });
});

function getRamp(){
  const v = $('charset').value;
  if (v === 'custom') return $('customRamp').value || CHARSETS.default;
  return CHARSETS[v] || CHARSETS.default;
}

function applyGammaContrast(v, gamma, contrast){
  let x = v / 255;
  x = Math.pow(x, 1 / Math.max(0.01, gamma));
  let c = x * 255;
  // contrast: scale around 128
  c = (c - 128) * (1 + contrast/100) + 128;
  return Math.max(0, Math.min(255, c));
}

function gen(){
  if (!img) return;
  $('spinner').classList.add('show');
  setTimeout(() => {
    try {
      const width = parseInt($('width').value);
      const scaleX = parseInt($('scaleX').value)/100;
      const scaleY = parseInt($('scaleY').value)/100;
      const charAspect = parseInt($('aspectRatio').value)/10;
      const gamma = parseInt($('gamma').value)/10;
      const contrast = parseInt($('contrast').value);
      const ramp = getRamp();
      const invert = $('invert').value === '1';
      const color = $('color').value === '1';

      const aspect = img.height / img.width;
      const cols = Math.max(1, Math.round(width * scaleX));
      const rows = Math.max(1, Math.round(width * aspect * scaleY / charAspect));

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      canvas.width = cols; canvas.height = rows;
      ctx.drawImage(img, 0, 0, cols, rows);
      const data = ctx.getImageData(0,0,cols,rows).data;

      const container = $('ascii');
      container.innerHTML = '';
      container.style.fontFamily = $('font').value;
      let textOut = '';
      const cells = [];

      for (let y = 0; y < rows; y++) {
        let lineText = '';
        const lineDiv = color ? document.createElement('div') : null;
        const lineCells = [];
        for (let x = 0; x < cols; x++) {
          const i = (y*cols+x)*4;
          let r = data[i], g = data[i+1], b = data[i+2];
          let lum = 0.299*r + 0.587*g + 0.114*b;
          lum = applyGammaContrast(lum, gamma, contrast);
          if (invert) lum = 255 - lum;
          const idx = Math.min(ramp.length-1, Math.floor(lum/255*(ramp.length-1)));
          const ch = ramp[idx];
          lineText += ch;
          lineCells.push({ char: ch, color: color ? `rgb(${r},${g},${b})` : null });
          if (color) {
            // keep original-ish color but adjusted
            const span = document.createElement('span');
            span.textContent = ch;
            span.style.color = `rgb(${r},${g},${b})`;
            lineDiv.appendChild(span);
          }
        }
        textOut += lineText + '\n';
        cells.push(lineCells);
        if (color) container.appendChild(lineDiv);
        else { const d = document.createElement('div'); d.textContent = lineText; container.appendChild(d); }
      }
      lastAsciiData = {
        cols, rows, cells,
        bgColor: '#000000',
        textColor: '#ffffff',
        fontFamily: $('font').value
      };
      $('out').value = textOut;
    } finally {
      $('spinner').classList.remove('show');
    }
  }, 10);
}

$('gen').addEventListener('click', gen);

$('copy').addEventListener('click', async () => {
  const text = $('out').value;
  try {
    // Write both plain text and HTML with monospace <pre>, so paste targets
    // that support rich text keep a fixed-width font (no broken image).
    const html = '<pre style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:12px;white-space:pre;">' + text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</pre>';
    const blobText = new Blob([text], {type:'text/plain'});
    const blobHtml = new Blob([html], {type:'text/html'});
    await navigator.clipboard.write([
      new ClipboardItem({'text/plain': blobText, 'text/html': blobHtml})
    ]);
    alert(I18N[currentLang].copied);
  } catch (e) {
    // Fallback for browsers without ClipboardItem
    try {
      await navigator.clipboard.writeText(text);
      alert(I18N[currentLang].copied);
    } catch (e2) {
      alert(I18N[currentLang].fail);
    }
  }
});
$('downloadTxt').addEventListener('click', () => {
  const blob = new Blob([$('out').value], {type:'text/plain'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'ascii.txt';
  a.click();
});

$('downloadAnsi').addEventListener('click', () => {
  if (!lastAsciiData) { alert(I18N[currentLang].noGen); return; }
  // ANSI 24-bit truecolor: each char wrapped with \x1b[38;2;r;gb m ... \x1b[0m
  const { cols, rows, cells } = lastAsciiData;
  let out = '';
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const cell = cells[y][x];
      if (cell.color) {
        const m = cell.color.match(/rgb\((\d+),(\d+),(\d+)\)/);
        if (m) {
          out += '\x1b[38;2;' + m[1] + ';' + m[2] + ';' + m[3] + 'm' + cell.char + '\x1b[0m';
        } else {
          out += cell.char;
        }
      } else {
        out += cell.char;
      }
    }
    out += '\n';
  }
  const blob = new Blob([out], {type:'text/plain'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'ascii.ans';
  a.click();
});

$('downloadPng').addEventListener('click', () => {
  // render ascii text to canvas
  const text = $('out').value;
  const lines = text.split('\n');
  const fontSize = 8;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const charW = fontSize * 0.6;
  const charH = fontSize;
  canvas.width = Math.ceil(lines.reduce((m,l)=>Math.max(m,l.length),0)*charW);
  canvas.height = Math.ceil(lines.length*charH);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.font = `${fontSize}px ${$('font').value}`;
  ctx.fillStyle = '#ffffff';
  lines.forEach((l,y)=> ctx.fillText(l, 0, (y+1)*charH - 2));
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = 'ascii.png';
  a.click();
});

function escapeXml(unsafe) {
  return unsafe.replace(/[<>&'"]/g, function (c) {
    switch (c) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case '\'': return '&apos;';
      case '"': return '&quot;';
    }
  });
}

$('downloadSvg').addEventListener('click', () => {
  if (!lastAsciiData) { alert(I18N[currentLang].noGen); return; }
  const { cols, rows, cells, bgColor, textColor, fontFamily } = lastAsciiData;
  const fontSize = 8;
  const charH = fontSize;
  const width = Math.ceil(cols * fontSize * 0.6);
  const height = Math.ceil(rows * charH);

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`;
  svg += `<rect width="100%" height="100%" fill="${bgColor}"/>`;
  svg += `<text font-family="${fontFamily}" font-size="${fontSize}" xml:space="preserve" fill="${textColor}">`;

  for (let y = 0; y < rows; y++) {
    let lineTspans = '';
    for (let x = 0; x < cols; x++) {
      const cell = cells[y][x];
      const ch = escapeXml(cell.char);
      if (cell.color) {
        lineTspans += `<tspan fill="${cell.color}">${ch}</tspan>`;
      } else {
        lineTspans += ch;
      }
    }
    if (y === 0) {
      svg += `<tspan x="0" y="${fontSize}">${lineTspans}</tspan>`;
    } else {
      svg += `<tspan x="0" dy="${charH}">${lineTspans}</tspan>`;
    }
  }
  svg += `</text></svg>`;

  const blob = new Blob([svg], {type:'image/svg+xml'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'ascii.svg';
  a.click();
});


const I18N = {
  ru: {
    title: "ASCII Art Generator",
    contact: "Написать / оценить",
    drop: "Перетащи картинку сюда или кликни",
    width: "Ширина (символов):",
    scaleX: "Сжатие по ширине:",
    scaleY: "Сжатие по высоте:",
    aspect: "Пропорции символа:",
    gamma: "Гамма:",
    contrast: "Контраст:",
    charset: "Набор символов",
    invert: "Инверсия",
    invertNo: "Нет",
    invertYes: "Да",
    color: "Цвет",
    colorMono: "Монохром",
    colorFull: "Цветной",
    font: "Шрифт",
    presets: "Пресеты",
    gen: "Сгенерировать",
    copy: "Копировать",
    txt: "Скачать .txt",
    ansi: "Скачать .ans",
    png: "Скачать PNG",
    svg: "Скачать SVG",
    result: "Результат (текст)",
    spinner: "Generating...",
    noImg: "Сначала загрузи картинку",
    copied: "Скопировано",
    fail: "Не удалось",
    noGen: "Сначала сгенерируй картинку"
  },
  en: {
    title: "ASCII Art Generator",
    contact: "Contact / Rate",
    drop: "Drag & drop an image here or click",
    width: "Width (chars):",
    scaleX: "Scale X:",
    scaleY: "Scale Y:",
    aspect: "Char aspect:",
    gamma: "Gamma:",
    contrast: "Contrast:",
    charset: "Charset",
    invert: "Invert",
    invertNo: "No",
    invertYes: "Yes",
    color: "Color",
    colorMono: "Monochrome",
    colorFull: "Color",
    font: "Font",
    presets: "Presets",
    gen: "Generate",
    copy: "Copy",
    txt: "Download .txt",
    ansi: "Download .ans",
    png: "Download PNG",
    svg: "Download SVG",
    result: "Result (text)",
    spinner: "Generating...",
    noImg: "Load an image first",
    copied: "Copied",
    fail: "Failed",
    noGen: "Generate an image first"
  }
,

  pl: {
    title: "Generator ASCII Art",
    drop: "Przeciągnij obraz tutaj lub kliknij",
    width: "Szerokość (znaki):",
    scaleX: "Skala X:",
    scaleY: "Skala Y:",
    aspect: "Proporcje znaku:",
    gamma: "Gamma:",
    contrast: "Kontrast:",
    charset: "Zestaw znaków",
    invert: "Inwersja",
    color: "Kolor",
    font: "Czcionka",
    presets: "Presety",
    gen: "Generuj",
    copy: "Kopiuj",
    txt: "Pobierz .txt",
    png: "Pobierz PNG",
    svg: "Pobierz SVG",
    result: "Wynik (tekst)",
    spinner: "Generowanie...",
    noImg: "Najpierw załaduj obraz",
    copied: "Skopiowano",
    fail: "Nie udało się",
    noGen: "Najpierw wygeneruj obraz"
  },
  es: {
    title: "Generador de Arte ASCII",
    drop: "Arrastra una imagen aquí o haz clic",
    width: "Ancho (caracteres):",
    scaleX: "Escala X:",
    scaleY: "Escala Y:",
    aspect: "Proporción del carácter:",
    gamma: "Gamma:",
    contrast: "Contraste:",
    charset: "Conjunto de caracteres",
    invert: "Invertir",
    color: "Color",
    font: "Fuente",
    presets: "Presets",
    gen: "Generar",
    copy: "Copiar",
    txt: "Descargar .txt",
    png: "Descargar PNG",
    svg: "Descargar SVG",
    result: "Resultado (texto)",
    spinner: "Generando...",
    noImg: "Primero carga una imagen",
    copied: "Copiado",
    fail: "Falló",
    noGen: "Primero genera una imagen"
  },
  zh: {
    title: "ASCII 艺术生成器",
    drop: "拖放图片到此处或点击",
    width: "宽度（字符数）：",
    scaleX: "横向缩放：",
    scaleY: "纵向缩放：",
    aspect: "字符比例：",
    gamma: "伽马：",
    contrast: "对比度：",
    charset: "字符集",
    invert: "反色",
    color: "颜色",
    font: "字体",
    presets: "预设",
    gen: "生成",
    copy: "复制",
    txt: "下载 .txt",
    png: "下载 PNG",
    svg: "下载 SVG",
    result: "结果（文本）",
    spinner: "生成中...",
    noImg: "请先加载图片",
    copied: "已复制",
    fail: "失败",
    noGen: "请先生成图片"
  }
};

let currentLang = localStorage.getItem('lang') || 'ru';
function applyLang(lang) {
  currentLang = lang;
  localStorage.setItem('lang', lang);
  const t = I18N[lang];
  document.querySelector('header h1').textContent = t.title;
  document.getElementById('drop').textContent = (img ? document.getElementById('drop').textContent : t.drop);
  // labels: find by following text? We'll update by id-ish: update button texts
  document.getElementById('gen').textContent = t.gen;
  document.getElementById('copy').textContent = t.copy;
  document.getElementById('downloadTxt').textContent = t.txt;
  document.getElementById('downloadAnsi').textContent = t.ansi;
  document.getElementById('downloadPng').textContent = t.png;
  document.getElementById('downloadSvg').textContent = t.svg;
  // update select options
  const inv = document.getElementById('invert');
  if (inv.options.length >= 2) { inv.options[0].textContent = t.invertNo; inv.options[1].textContent = t.invertYes; }
  const col = document.getElementById('color');
  if (col.options.length >= 2) { col.options[0].textContent = t.colorMono; col.options[1].textContent = t.colorFull; }
  document.getElementById('spinner').textContent = t.spinner;
  // labels preceding inputs: update by walking labels
  const labels = document.querySelectorAll('.panel label');
  labels.forEach(l => {
    const txt = l.textContent;
    if (txt.includes('Ширина') || txt.includes('Width')) l.textContent = t.width;
    if (txt.includes('Сжатие по ширине') || txt.includes('Scale X')) l.textContent = t.scaleX;
    if (txt.includes('Сжатие по высоте') || txt.includes('Scale Y')) l.textContent = t.scaleY;
    if (txt.includes('Пропорции') || txt.includes('Char aspect')) l.textContent = t.aspect;
    if (txt.includes('Гамма') || txt.includes('Gamma')) l.textContent = t.gamma;
    if (txt.includes('Контраст') || txt.includes('Contrast')) l.textContent = t.contrast;
    if (txt.includes('Набор') || txt.includes('Charset')) l.textContent = t.charset;
    if (txt.includes('Инверсия') || txt.includes('Invert')) l.textContent = t.invert;
    if (txt.includes('Цвет') || txt.includes('Color')) l.textContent = t.color;
    if (txt.includes('Шрифт') || txt.includes('Font')) l.textContent = t.font;
    if (txt.includes('Пресеты') || txt.includes('Presets')) l.textContent = t.presets;
    if (txt.includes('Результат') || txt.includes('Result')) l.textContent = t.result;
  });
  document.getElementById('langBtn').textContent = lang === 'ru' ? 'RU/EN' : 'EN/RU';
  document.getElementById('contactLink').textContent = '>_ ' + t.contact;
}
document.getElementById('langBtn').addEventListener('click', () => {
  applyLang(currentLang === 'ru' ? 'en' : 'ru');
});
applyLang(currentLang);



// Zoom & pan
let zoom = 1, panX = 0, panY = 0;
const zoomWrap = document.getElementById('zoomWrap');
const previewEl = document.getElementById('preview');
function applyZoom() {
  zoomWrap.style.transform = `translate(${panX}px,${panY}px) scale(${zoom})`;
  document.getElementById('zoomLevel').textContent = Math.round(zoom*100) + '%';
}
previewEl.addEventListener('wheel', (e) => {
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.1 : 0.9;
  zoom = Math.min(8, Math.max(0.3, zoom * factor));
  applyZoom();
}, { passive: false });

// drag pan
let dragging = false, lastX = 0, lastY = 0;
zoomWrap.addEventListener('mousedown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; zoomWrap.style.cursor = 'grabbing'; });
window.addEventListener('mousemove', (e) => {
  if (!dragging) return;
  panX += e.clientX - lastX;
  panY += e.clientY - lastY;
  lastX = e.clientX; lastY = e.clientY;
  applyZoom();
});
window.addEventListener('mouseup', () => { dragging = false; zoomWrap.style.cursor = 'grab'; });

// touch pinch + pan
let touches = [];
previewEl.addEventListener('touchstart', (e) => {
  touches = Array.from(e.touches);
  if (touches.length === 1) { dragging = true; lastX = touches[0].clientX; lastY = touches[0].clientY; }
}, { passive: true });
previewEl.addEventListener('touchmove', (e) => {
  e.preventDefault();
  const t = Array.from(e.touches);
  if (t.length === 2) {
    const d0 = Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
    const d1 = Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    zoom = Math.min(8, Math.max(0.3, zoom * (d1 / d0)));
    applyZoom();
  } else if (t.length === 1 && dragging) {
    panX += t[0].clientX - lastX;
    panY += t[0].clientY - lastY;
    lastX = t[0].clientX; lastY = t[0].clientY;
    applyZoom();
  }
  touches = t;
}, { passive: false });
previewEl.addEventListener('touchend', () => { dragging = false; touches = []; });

// double click reset
previewEl.addEventListener('dblclick', () => { zoom = 1; panX = 0; panY = 0; applyZoom(); });


// init font style
$('ascii').style.fontFamily = $('font').value;
