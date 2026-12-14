// ตัวแปรระบบเสียง Web Audio API
let audioCtx = null;
let masterGain = null;
let analyser = null;
let selectedWaveform = 'sine';
let masterVolume = 0.5;

// เก็บรายการโน้ตที่กำลังเล่นอยู่ (รองรับการกดพร้อมกันหลายโน้ตและกันเสียงค้าง)
const activeNotes = new Map();

// อ้างอิง DOM Elements
const canvas = document.getElementById('oscilloscope');
const ctx = canvas.getContext('2d');
const currentNoteEl = document.getElementById('current-note');
const currentFreqEl = document.getElementById('current-freq');
const volumeSlider = document.getElementById('volume-slider');
const volumeValueEl = document.getElementById('volume-value');
const waveButtons = document.querySelectorAll('.wave-btn');
const pianoKeys = document.querySelectorAll('.piano-key');

// สร้าง AudioContext เมื่อผู้ใช้เริ่มโต้ตอบครั้งแรก
function initAudio() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContextClass();

    masterGain = audioCtx.createGain();
    masterGain.gain.value = masterVolume;

    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 2048;

    masterGain.connect(analyser);
    analyser.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

// เริ่มเล่นเสียงตามตัวโน้ตและความถี่ (Hz)
function startNote(note, freq) {
  initAudio();
  if (activeNotes.has(note)) return;

  const osc = audioCtx.createOscillator();
  const noteGain = audioCtx.createGain();

  osc.type = selectedWaveform;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

  // Fade-in สั้นๆ ป้องกันเสียงกระตุกตอนเริ่มกด
  noteGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
  noteGain.gain.exponentialRampToValueAtTime(0.4, audioCtx.currentTime + 0.02);

  osc.connect(noteGain);
  noteGain.connect(masterGain);
  osc.start();

  activeNotes.set(note, { osc, noteGain });

  // ไฮไลต์ปุ่มเปียโนและอัปเดตหน้าจอ Monitor
  const keyEl = document.querySelector(`.piano-key[data-note="${note}"]`);
  if (keyEl) keyEl.classList.add('active');

  currentNoteEl.textContent = note;
  currentFreqEl.textContent = `${Number(freq).toFixed(2)} Hz`;
}

// หยุดเสียงของตัวโน้ตอย่างนุ่มนวล (ป้องกันเสียงป๊อก)
function stopNote(note) {
  const active = activeNotes.get(note);
  if (!active || !audioCtx) return;

  const { osc, noteGain } = active;
  const now = audioCtx.currentTime;

  noteGain.gain.cancelScheduledValues(now);
  noteGain.gain.setValueAtTime(Math.max(noteGain.gain.value, 0.001), now);
  noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

  osc.stop(now + 0.065);
  activeNotes.delete(note);

  const keyEl = document.querySelector(`.piano-key[data-note="${note}"]`);
  if (keyEl) keyEl.classList.remove('active');

  // หากไม่มีโน้ตค้างอยู่แล้ว ให้รีเซ็ตค่า Monitor
  if (activeNotes.size === 0) {
    currentNoteEl.textContent = '--';
    currentFreqEl.textContent = '0.00 Hz';
  }
}

// วาดเส้นตารางพื้นหลังบนหน้าจอ Oscilloscope
function drawGrid(width, height) {
  ctx.strokeStyle = 'rgba(38, 50, 77, 0.45)';
  ctx.lineWidth = 1;

  const stepX = 45;
  const stepY = 44;

  for (let x = 0; x <= width; x += stepX) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  for (let y = 0; y <= height; y += stepY) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // เส้นแกนกลางแนวนอน
  ctx.strokeStyle = 'rgba(0, 245, 212, 0.2)';
  ctx.beginPath();
  ctx.moveTo(0, height / 2);
  ctx.lineTo(width, height / 2);
  ctx.stroke();
}

// ลูปวาดกราฟคลื่นเสียงแบบ Real-time
function drawOscilloscope() {
  requestAnimationFrame(drawOscilloscope);

  const width = canvas.width;
  const height = canvas.height;

  ctx.fillStyle = '#060911';
  ctx.fillRect(0, 0, width, height);
  drawGrid(width, height);

  ctx.lineWidth = 3;
  ctx.strokeStyle = '#00f5d4';
  ctx.shadowBlur = 10;
  ctx.shadowColor = '#00f5d4';
  ctx.beginPath();

  if (analyser && activeNotes.size > 0) {
    const bufferLength = analyser.fftSize;
    const dataArray = new Uint8Array(bufferLength);
    analyser.getByteTimeDomainData(dataArray);

    const sliceWidth = width / bufferLength;
    let x = 0;

    for (let i = 0; i < bufferLength; i++) {
      const v = dataArray[i] / 128.0;
      const y = (v * height) / 2;

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
      x += sliceWidth;
    }
  } else {
    // เส้นตรงเมื่อยังไม่มีเสียงเล่น
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
  }

  ctx.stroke();
  ctx.shadowBlur = 0;
}

// Event: เลือกชนิดคลื่นเสียง (Sine, Square, Triangle, Sawtooth)
waveButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    waveButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedWaveform = btn.dataset.wave;
  });
});

// Event: ปรับระดับความดัง Master Volume
volumeSlider.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  volumeValueEl.textContent = `${val}%`;
  masterVolume = val / 100;
  if (masterGain && audioCtx) {
    masterGain.gain.setValueAtTime(masterVolume, audioCtx.currentTime);
  }
});

// Event: กดลิ่มเปียโนด้วยเมาส์และหน้าจอสัมผัส
pianoKeys.forEach((key) => {
  const note = key.dataset.note;
  const freq = parseFloat(key.dataset.freq);

  key.addEventListener('mousedown', () => startNote(note, freq));
  key.addEventListener('mouseup', () => stopNote(note));
  key.addEventListener('mouseleave', () => stopNote(note));

  key.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      startNote(note, freq);
    },
    { passive: false }
  );

  key.addEventListener('touchend', (e) => {
    e.preventDefault();
    stopNote(note);
  });
});

// Event: เล่นผ่านแป้นพิมพ์คอมพิวเตอร์
const keyToNoteMap = {};
pianoKeys.forEach((key) => {
  keyToNoteMap[key.dataset.key] = {
    note: key.dataset.note,
    freq: parseFloat(key.dataset.freq)
  };
});

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const mapped = keyToNoteMap[e.key.toLowerCase()];
  if (mapped) {
    startNote(mapped.note, mapped.freq);
  }
});

window.addEventListener('keyup', (e) => {
  const mapped = keyToNoteMap[e.key.toLowerCase()];
  if (mapped) {
    stopNote(mapped.note);
  }
});

// ฟังก์ชันเล่นเมโลดี้ตัวอย่างสำหรับสาธิต
function playMelody(sequence) {
  initAudio();
  let delay = 0;

  sequence.forEach(({ note, freq, duration }) => {
    setTimeout(() => {
      startNote(note, freq);
      setTimeout(() => stopNote(note), duration - 40);
    }, delay);
    delay += duration;
  });
}

document.getElementById('demo-scale').addEventListener('click', () => {
  const scale = [
    { note: 'C4', freq: 261.63, duration: 280 },
    { note: 'D4', freq: 293.66, duration: 280 },
    { note: 'E4', freq: 329.63, duration: 280 },
    { note: 'F4', freq: 349.23, duration: 280 },
    { note: 'G4', freq: 392.00, duration: 280 },
    { note: 'A4', freq: 440.00, duration: 280 },
    { note: 'B4', freq: 493.88, duration: 280 },
    { note: 'C5', freq: 523.25, duration: 500 }
  ];
  playMelody(scale);
});

document.getElementById('demo-twinkle').addEventListener('click', () => {
  const twinkle = [
    { note: 'C4', freq: 261.63, duration: 350 },
    { note: 'C4', freq: 261.63, duration: 350 },
    { note: 'G4', freq: 392.00, duration: 350 },
    { note: 'G4', freq: 392.00, duration: 350 },
    { note: 'A4', freq: 440.00, duration: 350 },
    { note: 'A4', freq: 440.00, duration: 350 },
    { note: 'G4', freq: 392.00, duration: 650 }
  ];
  playMelody(twinkle);
});

// เริ่มวาดหน้าจอ Oscilloscope ทันทีที่เปิดเว็บ
drawOscilloscope();