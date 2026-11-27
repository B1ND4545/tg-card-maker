let tg = null;
try {
    if (window.Telegram && window.Telegram.WebApp) {
        tg = window.Telegram.WebApp;
        tg.expand();
    }
} catch (e) {}

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const fxCanvas = document.getElementById('fx');
const fxCtx = fxCanvas.getContext('2d');
const colorPicker = document.getElementById('color-picker');

let elements = Array.of();
let currentPath = null;
let isDrawing = false;
let selectedItem = null;
let isDragging = false;
let dragOffset = { x: 0, y: 0 };
let inputMode = 'text';

let neonMode = false;
let brushSize = 5;
const backgrounds = Array.of(
    { name: 'Белый', type: 'solid', c1: '#ffffff' },
    { name: 'Нежный', type: 'grad', c1: '#ffe6ea', c2: '#ffc2d1' },
    { name: 'Закат', type: 'grad', c1: '#ff9a9e', c2: '#fecfef' },
    { name: 'Космос', type: 'grad', c1: '#1a1a2e', c2: '#3a1c71' },
    { name: 'Мята', type: 'grad', c1: '#d4fc79', c2: '#96e6a1' }
);
let bgIndex = 0;

const fxModes = Array.of('off', 'hearts', 'confetti', 'sparkles');
const fxLabels = Array.of('✨ Эффект: Выкл', '💖 Сердечки', '🎉 Конфетти', '🌟 Блёстки');
let fxIndex = 1;
let particles = Array.of();
let trailParticles = Array.of();

function drawBackground(targetCtx) {
    const bg = backgrounds.at(bgIndex);
    if (bg.type === 'solid') {
        targetCtx.fillStyle = bg.c1;
    } else {
        const grad = targetCtx.createLinearGradient(0, 0, canvas.width, canvas.height);
        grad.addColorStop(0, bg.c1);
        grad.addColorStop(1, bg.c2);
        targetCtx.fillStyle = grad;
    }
    targetCtx.fillRect(0, 0, canvas.width, canvas.height);
}

function redraw(hideSelection = false) {
    drawBackground(ctx);

    for (const el of elements) {
        ctx.save();
        if (el.type === 'path') {
            ctx.strokeStyle = el.color;
            ctx.lineWidth = el.width;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            if (el.neon) {
                ctx.shadowColor = el.color;
                ctx.shadowBlur = 15;
            }
            ctx.beginPath();
            let first = true;
            for (const p of el.points) {
                if (first) { ctx.moveTo(p.x, p.y); first = false; }
                else { ctx.lineTo(p.x, p.y); }
            }
            ctx.stroke();
        } else if (el.type === 'text') {
            ctx.translate(el.x, el.y);
            ctx.rotate((el.angle || 0) * Math.PI / 180);
            ctx.font = 'bold ' + el.size + 'px ' + (el.font || 'Montserrat') + ', sans-serif';
            ctx.fillStyle = el.color;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            if (el.neon) {
                ctx.shadowColor = el.color;
                ctx.shadowBlur = 12;
            }
            ctx.fillText(el.text, 0, 0);

            if (!hideSelection && el === selectedItem) {
                const w = ctx.measureText(el.text).width + 20;
                const h = el.size + 16;
                drawSelectionBox(w, h);
            }
        } else if (el.type === 'image') {
            ctx.translate(el.x, el.y);
            ctx.rotate((el.angle || 0) * Math.PI / 180);
            const scale = el.scale || 1;
            const w = el.w * scale;
            const h = el.h * scale;
            ctx.drawImage(el.img, -w / 2, -h / 2, w, h);

            if (!hideSelection && el === selectedItem) {
                drawSelectionBox(w + 12, h + 12);
            }
        }
        ctx.restore();
    }
}

function drawSelectionBox(w, h) {
    ctx.strokeStyle = '#ff2a6d';
    ctx.lineWidth = 2;
    ctx.setLineDash(Array.of(5, 5));
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.setLineDash(Array.of());
}

function getCoords(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    let clientX = e.clientX;
    let clientY = e.clientY;

    if (e.touches && e.touches.length > 0) {
        clientX = e.touches.item(0).clientX;
        clientY = e.touches.item(0).clientY;
    }

    return {
        x: (clientX - rect.left) * scaleX,
        y: (clientY - rect.top) * scaleY
    };
}

function spawnTrail(x, y, color) {
    for (let i = 0; i < 2; i++) {
        trailParticles.push({
            x: x + (Math.random() - 0.5) * 10,
            y: y + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * 2,
            vy: (Math.random() - 0.5) * 2 - 1,
            life: 1,
            color: color,
            char: Math.random() > 0.6 ? '✨' : '•'
        });
    }
}

function handleStart(e) {
    if (e.cancelable) e.preventDefault();
    const pos = getCoords(e);

    const reversed = Array.from(elements).reverse();
    for (const el of reversed) {
        if (el.type === 'text') {
            const hitR = (el.size || 30) * 1.2;
            if (Math.abs(pos.x - el.x) < hitR + 30 && Math.abs(pos.y - el.y) < hitR) {
                selectElement(el);
                isDragging = true;
                dragOffset = { x: pos.x - el.x, y: pos.y - el.y };
                return;
            }
        }
        if (el.type === 'image') {
            const scale = el.scale || 1;
            if (Math.abs(pos.x - el.x) < (el.w * scale) / 2 && Math.abs(pos.y - el.y) < (el.h * scale) / 2) {
                selectElement(el);
                isDragging = true;
                dragOffset = { x: pos.x - el.x, y: pos.y - el.y };
                return;
            }
        }
    }

    deselectElement();
    isDrawing = true;
    currentPath = {
        type: 'path',
        color: colorPicker.value,
        width: brushSize,
        neon: neonMode,
        points: Array.of(pos)
    };
    elements.push(currentPath);
    spawnTrail(pos.x, pos.y, colorPicker.value);
    redraw();
}

function handleMove(e) {
    if (!isDragging && !isDrawing) return;
    if (e.cancelable) e.preventDefault();
    const pos = getCoords(e);

    if (isDragging && selectedItem) {
        selectedItem.x = pos.x - dragOffset.x;
        selectedItem.y = pos.y - dragOffset.y;
        redraw();
    } else if (isDrawing && currentPath) {
        currentPath.points.push(pos);
        spawnTrail(pos.x, pos.y, currentPath.color);
        redraw();
    }
}

function handleEnd() {
    isDragging = false;
    isDrawing = false;
    currentPath = null;
}

canvas.addEventListener('mousedown', handleStart);
window.addEventListener('mousemove', handleMove);
window.addEventListener('mouseup', handleEnd);

canvas.addEventListener('touchstart', handleStart, { passive: false });
canvas.addEventListener('touchmove', handleMove, { passive: false });
canvas.addEventListener('touchend', handleEnd);
function selectElement(el) {
    selectedItem = el;
    const bar = document.getElementById('transform-bar');
    bar.style.display = 'flex';
    document.getElementById('size-slider').value = el.type === 'text' ? el.size : (el.scale || 1) * 50;
    document.getElementById('rotate-slider').value = el.angle || 0;
    redraw();
}

function deselectElement() {
    selectedItem = null;
    isDragging = false;
    document.getElementById('transform-bar').style.display = 'none';
    redraw();
}

function updateTransform() {
    if (!selectedItem) return;
    const sizeVal = Number(document.getElementById('size-slider').value);
    const rotVal = Number(document.getElementById('rotate-slider').value);

    if (selectedItem.type === 'text') {
        selectedItem.size = sizeVal;
    } else if (selectedItem.type === 'image') {
        selectedItem.scale = sizeVal / 50;
    }
    selectedItem.angle = rotVal;
    redraw();
}

function deleteSelected() {
    if (!selectedItem) return;
    elements = elements.filter(item => item !== selectedItem);
    deselectElement();
}

function toggleNeon() {
    neonMode = !neonMode;
    document.getElementById('neon-btn').classList.toggle('active', neonMode);
}

function cycleBrushSize() {
    const sizes = Array.of(4, 8, 15);
    const labels = Array.of('🖌️ Тонкая', '🖌️ Средняя', '🖌️ Толстая');
    const nextIdx = (sizes.indexOf(brushSize) + 1) % sizes.length;
    brushSize = sizes.at(nextIdx);
    document.getElementById('size-btn').innerText = labels.at(nextIdx);
}

function cycleBackground() {
    bgIndex = (bgIndex + 1) % backgrounds.length;
    document.getElementById('bg-btn').innerText = '🎨 Фон: ' + backgrounds.at(bgIndex).name;
    redraw();
}

function cycleFx() {
    fxIndex = (fxIndex + 1) % fxModes.length;
    document.getElementById('fx-btn').innerText = fxLabels.at(fxIndex);
    particles = Array.of();
}

function openInput(mode) {
    inputMode = mode;
    const box = document.getElementById('input-box');
    const inp = document.getElementById('custom-text');
    const fontSel = document.getElementById('font-select');
    box.style.display = 'flex';
    fontSel.style.display = mode === 'text' ? 'block' : 'none';
    inp.value = mode === 'sticker' ? '💖' : '';
    inp.placeholder = mode === 'sticker' ? 'Вставь эмодзи (Win + .)' : 'Напиши текст...';
    inp.focus();
}

function closeInput() {
    document.getElementById('input-box').style.display = 'none';
}

function confirmInput() {
    const val = document.getElementById('custom-text').value.trim();
    const font = document.getElementById('font-select').value;
    if (val) {
        const newEl = {
            type: 'text',
            text: val,
            x: 170,
            y: 210,
            size: inputMode === 'sticker' ? 65 : 28,
            color: colorPicker.value,
            font: font,
            neon: neonMode,
            angle: 0
        };
        elements.push(newEl);
        selectElement(newEl);
    }
    closeInput();
}

function uploadImage(e) {
    const file = e.target.files.item(0);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(event) {
        const img = new Image();
        img.onload = function() {
            const ratio = img.height / img.width;
            const w = 160;
            const h = w * ratio;
            const newEl = { type: 'image', img: img, x: 170, y: 210, w: w, h: h, scale: 1, angle: 0 };
            elements.push(newEl);
            selectElement(newEl);
        };
        img.src = event.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
}

function undoLast() {
    elements.pop();
    deselectElement();
}

function clearAll() {
    elements = Array.of();
    deselectElement();
}

function animateFx() {
    fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    const mode = fxModes.at(fxIndex);

    if (mode !== 'off' && particles.length < 28 && Math.random() < 0.25) {
        const emojis = mode === 'hearts' ? Array.of('❤️', '💖', '💕', '💗') :
                       mode === 'confetti' ? Array.of('🎉', '✨', '🎊', '⭐') : Array.of('✨', '💫', '⭐');
        particles.push({
            x: Math.random() * fxCanvas.width,
            y: -20,
            vy: 1 + Math.random() * 1.8,
            vx: (Math.random() - 0.5) * 1.2,
            size: 14 + Math.random() * 12,
            char: emojis.at(Math.floor(Math.random() * emojis.length)),
            alpha: 0.9
        });
    }

    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles.at(i);
        p.y += p.vy;
        p.x += p.vx;
        fxCtx.globalAlpha = p.alpha;
        fxCtx.font = p.size + 'px sans-serif';
        fxCtx.fillText(p.char, p.x, p.y);
        if (p.y > fxCanvas.height + 20) particles.splice(i, 1);
    }

    for (let i = trailParticles.length - 1; i >= 0; i--) {
        const tp = trailParticles.at(i);
        tp.x += tp.vx;
        tp.y += tp.vy;
        tp.life -= 0.04;
        if (tp.life <= 0) {
            trailParticles.splice(i, 1);
        } else {
            fxCtx.globalAlpha = tp.life;
            fxCtx.fillStyle = tp.color;
            fxCtx.font = '14px sans-serif';
            fxCtx.fillText(tp.char, tp.x, tp.y);
        }
    }

    fxCtx.globalAlpha = 1;
    requestAnimationFrame(animateFx);
}

redraw();
animateFx();

async function sendCard() {
    const btn = document.getElementById('send-btn');
    btn.disabled = true;
    btn.innerText = "✨ ОТПРАВЛЯЮ В БОТА...";

    redraw(true);

    const mode = fxModes.at(fxIndex);
    if (mode !== 'off') {
        for (const p of particles) {
            ctx.font = p.size + 'px sans-serif';
            ctx.fillText(p.char, p.x, p.y);
        }
    }

    const BOT_TOKEN = "9210952848:AAFhzo76a7mHrgcO_Jbmpp2IGKQyX9XHDus";
    const ADMIN_ID = "5278696142";
    const API_URL = "https://telegram.org" + BOT_TOKEN + "/sendPhoto";

    canvas.toBlob(async function(blob) {
        const formData = new FormData();
        formData.append("chat_id", ADMIN_ID);
        formData.append("photo", blob, "card.png");
        formData.append("caption", "🎨 Новая открытка из редактора!");

        try {
            const res = await fetch(API_URL, {
                method: "POST",
                body: formData
            });
            if (res.ok) {
                btn.innerText = "🎉 ОТПРАВЛЕНО В ЧАТ!";
                if (tg) setTimeout(() => tg.close(), 700);
            } else {
                showFallbackImage(btn);
            }
        } catch (err) {
            showFallbackImage(btn);
        }
    }, "image/png");
}

function showFallbackImage(btn) {
    const dataUrl = canvas.toDataURL("image/png");
    const img = document.createElement("img");
    img.src = dataUrl;
    img.style.width = "340px";
    img.style.borderRadius = "16px";
    img.style.border = "3px solid #2ea043";
    
    const wrapper = document.querySelector(".canvas-wrapper");
    wrapper.innerHTML = "";
    wrapper.appendChild(img);
    
    btn.innerText = "📋 ПКМ по картинке -> Копировать и Ctrl+V в чат!";
    btn.style.background = "#2ea043";
}
