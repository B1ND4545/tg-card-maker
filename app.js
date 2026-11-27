let tg = null;
try {
    if (window.Telegram && window.Telegram.WebApp) {
        tg = window.Telegram.WebApp;
        tg.expand();
    }
} catch (e) {}

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const colorPicker = document.getElementById('color-picker');

let elements = [];
let currentPath = null;
let isDrawing = false;
let selectedItem = null;
let dragOffset = { x: 0, y: 0 };
let inputMode = 'text';

function redraw() {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (const el of elements) {
        if (el.type === 'path') {
            ctx.strokeStyle = el.color;
            ctx.lineWidth = 5;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            let first = true;
            for (const p of el.points) {
                if (first) {
                    ctx.moveTo(p.x, p.y);
                    first = false;
                } else {
                    ctx.lineTo(p.x, p.y);
                }
            }
            ctx.stroke();
        } else if (el.type === 'text') {
            ctx.font = `bold ${el.size}px sans-serif`;
            ctx.fillStyle = el.color;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(el.text, el.x, el.y);
        } else if (el.type === 'image') {
            ctx.drawImage(el.img, el.x - el.w / 2, el.y - el.h / 2, el.w, el.h);
        }
    }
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

function handleStart(e) {
    if (e.cancelable) e.preventDefault();
    const pos = getCoords(e);

    const reversed = [...elements].reverse();
    for (const el of reversed) {
        if (el.type === 'text' && Math.abs(pos.x - el.x) < 75 && Math.abs(pos.y - el.y) < 35) {
            selectedItem = el;
            dragOffset = { x: pos.x - el.x, y: pos.y - el.y };
            return;
        }
        if (el.type === 'image' && Math.abs(pos.x - el.x) < el.w / 2 && Math.abs(pos.y - el.y) < el.h / 2) {
            selectedItem = el;
            dragOffset = { x: pos.x - el.x, y: pos.y - el.y };
            return;
        }
    }

    isDrawing = true;
    currentPath = { type: 'path', color: colorPicker.value, points: [pos] };
    elements.push(currentPath);
    redraw();
}

function handleMove(e) {
    if (!selectedItem && !isDrawing) return;
    if (e.cancelable) e.preventDefault();
    const pos = getCoords(e);

    if (selectedItem) {
        selectedItem.x = pos.x - dragOffset.x;
        selectedItem.y = pos.y - dragOffset.y;
        redraw();
    } else if (isDrawing && currentPath) {
        currentPath.points.push(pos);
        redraw();
    }
}

function handleEnd() {
    isDrawing = false;
    currentPath = null;
    selectedItem = null;
}

canvas.addEventListener('mousedown', handleStart);
window.addEventListener('mousemove', handleMove);
window.addEventListener('mouseup', handleEnd);

canvas.addEventListener('touchstart', handleStart, { passive: false });
canvas.addEventListener('touchmove', handleMove, { passive: false });
canvas.addEventListener('touchend', handleEnd);

function openInput(mode) {
    inputMode = mode;
    const box = document.getElementById('input-box');
    const inp = document.getElementById('custom-text');
    box.style.display = 'flex';
    inp.value = mode === 'sticker' ? '❤️' : '';
    inp.placeholder = mode === 'sticker' ? 'Вставь эмодзи (Win + .)' : 'Напиши текст...';
    inp.focus();
}

function closeInput() {
    document.getElementById('input-box').style.display = 'none';
}

function confirmInput() {
    const val = document.getElementById('custom-text').value.trim();
    if (val) {
        elements.push({
            type: 'text',
            text: val,
            x: 170,
            y: 215,
            size: inputMode === 'sticker' ? 65 : 26,
            color: colorPicker.value
        });
        redraw();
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
            const w = 180;
            const h = w * ratio;
            elements.push({ type: 'image', img: img, x: 170, y: 215, w: w, h: h });
            redraw();
        };
        img.src = event.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
}

function undoLast() {
    elements.pop();
    redraw();
}

function clearAll() {
    elements = [];
    redraw();
}

redraw();

async function sendCard() {
    const btn = document.getElementById('send-btn');
    btn.disabled = true;
    btn.innerText = "⏳ ОТПРАВЛЯЮ...";

    const BOT_TOKEN = "9210952848:AAFhzo76a7mHrgcO_Jbmpp2IGKQyX9XHDus";
    const ADMIN_ID = "5278696142";

    canvas.toBlob(async function(blob) {
        const formData = new FormData();
        formData.append("chat_id", ADMIN_ID);
        formData.append("photo", blob, "card.png");
        formData.append("caption", "#new_card");

        try {
            const res = await fetch(`https://telegram.org{BOT_TOKEN}/sendPhoto`, {
                method: "POST",
                body: formData
            });
            if (res.ok) {
                btn.innerText = "✅ ОТПРАВЛЕНО!";
                if (tg) setTimeout(() => tg.close(), 500);
            } else {
                btn.innerText = "❌ Ошибка! Нажми /start в боте";
                btn.disabled = false;
            }
        } catch (err) {
            btn.innerText = "❌ Ошибка сети";
            btn.disabled = false;
        }
    }, "image/png");
}
