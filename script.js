/* ============================================================
   GLYCOPREDICT AI — script.js v2
   ============================================================ */

// ─── Canvas Grid Background ─────────────────────────────────
(function drawGrid() {
    const canvas = document.getElementById('grid-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    function resize() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        render();
    }

    function render() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const step = 40;
        ctx.strokeStyle = 'rgba(255,255,255,0.035)';
        ctx.lineWidth = 0.8;

        for (let x = 0; x < canvas.width; x += step) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, canvas.height);
            ctx.stroke();
        }
        for (let y = 0; y < canvas.height; y += step) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
        }
    }

    window.addEventListener('resize', resize);
    resize();
})();


// ─── Slider Configs ─────────────────────────────────────────
const SLIDER_CONFIGS = [
    { slider: 'pregnancies',             num: 'pregnancies-num',             track: 'pregnancies-track',  max: 20,  hint: null },
    { slider: 'glucose',                 num: 'glucose-num',                 track: 'glucose-track',      max: 300, hint: 'glucose-hint',   hintFn: glucoseHint },
    { slider: 'bloodPressure',           num: 'bloodPressure-num',           track: 'bloodPressure-track',max: 200, hint: 'bp-hint',        hintFn: bpHint },
    { slider: 'skinThickness',           num: 'skinThickness-num',           track: 'skinThickness-track',max: 99,  hint: null },
    { slider: 'insulin',                 num: 'insulin-num',                 track: 'insulin-track',      max: 846, hint: null },
    { slider: 'bmi',                     num: 'bmi-num',                     track: 'bmi-track',          max: 70,  hint: 'bmi-hint',       hintFn: bmiHint },
    { slider: 'diabetesPedigreeFunction',num: 'diabetesPedigreeFunction-num',track: 'dpf-track',          max: 2.5, hint: null },
    { slider: 'age',                     num: 'age-num',                     track: 'age-track',          max: 90,  hint: null },
];


// ─── Init ────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    initSliders();
    fetchMetrics();

    document.getElementById('predictor-form').addEventListener('submit', onSubmit);
    document.getElementById('reset-btn').addEventListener('click', resetView);
});


// ─── Slider sync & fill tracks ──────────────────────────────
function initSliders() {
    SLIDER_CONFIGS.forEach(cfg => {
        const slider = document.getElementById(cfg.slider);
        const num    = document.getElementById(cfg.num);
        if (!slider || !num) return;

        const update = (val) => {
            const pct = ((val - parseFloat(slider.min)) / (parseFloat(slider.max) - parseFloat(slider.min))) * 100;
            // Update gradient track fill
            slider.style.background = `linear-gradient(to right, var(--teal) 0%, var(--teal) ${pct}%, rgba(255,255,255,0.07) ${pct}%, rgba(255,255,255,0.07) 100%)`;

            // Dynamic hint
            if (cfg.hintFn) {
                const hintEl   = document.getElementById(cfg.hint);
                const groupEl  = slider.closest('.field-group');
                const { text, level } = cfg.hintFn(val);
                if (hintEl)  { hintEl.textContent = text; hintEl.className = `field-hint ${level === 'warn' ? 'hint-warn' : level === 'ok' ? 'hint-ok' : ''}`; }
                if (groupEl) { groupEl.className = `field-group ${level === 'warn' ? 'field-warn' : level === 'ok' ? 'field-ok' : ''}`; }
            }
        };

        slider.addEventListener('input', e => { num.value = e.target.value; update(parseFloat(e.target.value)); });
        num.addEventListener('change', e => {
            let v = parseFloat(e.target.value);
            const mn = parseFloat(slider.min), mx = parseFloat(slider.max);
            if (isNaN(v)) v = mn;
            v = Math.min(mx, Math.max(mn, v));
            num.value = v; slider.value = v;
            update(v);
        });

        // Run once on load
        update(parseFloat(slider.value));
    });
}


// ─── Hint helpers ───────────────────────────────────────────
function glucoseHint(v) {
    if (v === 0) return { text: 'Value 0 → auto-imputed by model', level: '' };
    if (v < 100) return { text: 'Normal fasting (< 100 mg/dL)', level: 'ok' };
    if (v < 140) return { text: 'Pre-meal normal (< 140 mg/dL)', level: 'ok' };
    if (v < 200) return { text: '⚠ Impaired / Prediabetic range', level: 'warn' };
    return { text: '🔴 High — Diabetic threshold (≥ 200)', level: 'warn' };
}

function bpHint(v) {
    if (v === 0) return { text: 'Value 0 → auto-imputed by model', level: '' };
    if (v < 60)  return { text: '⚠ Low diastolic (< 60 mmHg)', level: 'warn' };
    if (v <= 80) return { text: 'Normal diastolic (60–80 mmHg)', level: 'ok' };
    if (v <= 90) return { text: '⚠ Pre-hypertension (80–90)', level: 'warn' };
    return { text: '🔴 Stage 1+ Hypertension (> 90)', level: 'warn' };
}

function bmiHint(v) {
    if (v === 0)    return { text: 'Value 0 → auto-imputed by model', level: '' };
    if (v < 18.5)   return { text: '⚠ Underweight (< 18.5)', level: 'warn' };
    if (v < 25.0)   return { text: 'Normal weight (18.5–24.9)', level: 'ok' };
    if (v < 30.0)   return { text: '⚠ Overweight (25.0–29.9)', level: 'warn' };
    return { text: '🔴 Obese (≥ 30.0)', level: 'warn' };
}


// ─── Fetch metrics from backend ─────────────────────────────
async function fetchMetrics() {
    try {
        const res = await fetch('/api/metrics');
        if (!res.ok) return;
        const d = await res.json();
        if (!d.accuracy) return;

        const set = (id, val, decimals=1) => {
            const el = document.getElementById(id);
            if (el) el.textContent = `${(val * 100).toFixed(decimals)}%`;
        };

        set('m-accuracy',  d.accuracy);
        set('m-precision', d.precision);
        set('m-recall',    d.recall);
        set('m-f1',        d.f1_score);

        // Animate pill bars
        requestAnimationFrame(() => {
            const bars = document.querySelectorAll('.pill-fill');
            bars[0] && (bars[0].style.width = `${(d.accuracy * 100).toFixed(1)}%`);
            bars[1] && (bars[1].style.width = `${(d.precision * 100).toFixed(1)}%`);
            bars[2] && (bars[2].style.width = `${(d.recall * 100).toFixed(1)}%`);
            bars[3] && (bars[3].style.width = `${(d.f1_score * 100).toFixed(1)}%`);
        });

        // Update confusion matrix if present
        if (d.confusion_matrix) {
            const cm = d.confusion_matrix;
            const cells = document.querySelectorAll('.cm-cell');
            if (cells.length === 4) {
                cells[0].textContent = cm[0][0];
                cells[1].textContent = cm[0][1];
                cells[2].textContent = cm[1][0];
                cells[3].textContent = cm[1][1];
            }
        }
    } catch(e) { /* silent */ }
}


// ─── Form submit ─────────────────────────────────────────────
async function onSubmit(e) {
    e.preventDefault();

    showView('view-loading');
    document.getElementById('submit-btn').disabled = true;

    // Animate load steps
    const steps = ['ls-1','ls-2','ls-3','ls-4'];
    let stepIdx = 0;
    const stepInterval = setInterval(() => {
        if (stepIdx > 0) {
            const prev = document.getElementById(steps[stepIdx - 1]);
            if (prev) { prev.classList.remove('active'); prev.classList.add('done'); }
        }
        if (stepIdx < steps.length) {
            const cur = document.getElementById(steps[stepIdx]);
            if (cur) cur.classList.add('active');
        }
        stepIdx++;
    }, 350);

    const payload = {
        pregnancies:               parseFloat(document.getElementById('pregnancies').value),
        glucose:                   parseFloat(document.getElementById('glucose').value),
        bloodPressure:             parseFloat(document.getElementById('bloodPressure').value),
        skinThickness:             parseFloat(document.getElementById('skinThickness').value),
        insulin:                   parseFloat(document.getElementById('insulin').value),
        bmi:                       parseFloat(document.getElementById('bmi').value),
        diabetesPedigreeFunction:  parseFloat(document.getElementById('diabetesPedigreeFunction').value),
        age:                       parseFloat(document.getElementById('age').value),
    };

    const t0 = Date.now();

    try {
        const res = await fetch('/api/predict', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        const minDelay = 1600;
        const elapsed = Date.now() - t0;
        await delay(Math.max(0, minDelay - elapsed));

        clearInterval(stepInterval);
        // Mark all steps done
        steps.forEach(id => {
            const el = document.getElementById(id);
            if (el) { el.classList.remove('active'); el.classList.add('done'); }
        });

        await delay(300);
        renderResult(data, payload);
        showView('view-result');

    } catch (err) {
        clearInterval(stepInterval);
        alert(`Prediction failed: ${err.message}\n\nMake sure server.py is running.`);
        showView('view-idle');
    } finally {
        document.getElementById('submit-btn').disabled = false;
        // Reset steps for next run
        steps.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.classList.remove('active', 'done');
        });
    }
}


// ─── Render result ───────────────────────────────────────────
function renderResult(data, inputs) {
    const prob       = data.probability;
    const prediction = data.prediction;
    const pct        = Math.round(prob * 100);
    const isHigh     = prediction === 1;

    // 1. Gauge
    animateGauge(pct, isHigh);

    // 2. Verdict badge
    const badge = document.getElementById('verdict-badge');
    const desc  = document.getElementById('verdict-desc');

    badge.className = `verdict-badge ${isHigh ? 'high' : 'low'}`;
    document.getElementById('verdict-icon').textContent = isHigh ? '⚠️' : '✅';
    document.getElementById('verdict-text').textContent = isHigh ? 'HIGH RISK' : 'LOW RISK';

    if (isHigh) {
        desc.textContent = `The Logistic Regression model detected a ${pct}% diabetes probability — a clinically significant positive signal based on the patient's presented biomarkers.`;
    } else {
        desc.textContent = `The model estimates only a ${pct}% diabetes probability. Biomarker readings fall within acceptable clinical ranges for metabolic health.`;
    }

    // 3. Feature breakdown bars
    renderBreakdown(inputs, isHigh);

    // 4. Recommendations
    renderRecommendations(inputs, isHigh);
}


// ─── Gauge animation ─────────────────────────────────────────
function animateGauge(pct, isHigh) {
    const fillEl   = document.getElementById('gauge-fill');
    const needleEl = document.getElementById('gauge-needle');
    const pctEl    = document.getElementById('gauge-pct');

    // Colour
    const colour = isHigh ? 'var(--risk-high)' : pct > 40 ? 'var(--risk-med)' : 'var(--risk-low)';
    fillEl.style.stroke = colour;

    // The gauge arc total is 283 (pi * r = 3.14159 * 90 ≈ 283)
    const totalArc = 283;
    const offset   = totalArc * (1 - pct / 100);
    fillEl.style.strokeDashoffset = offset;

    // Needle: -90deg = 0%, +90deg = 100%
    const angle = -90 + (pct / 100) * 180;
    needleEl.style.transform = `rotate(${angle}deg)`;
    needleEl.style.transformOrigin = '110px 110px';

    // Rolling number
    let current = 0;
    const duration = 1200;
    const step = Math.max(1, Math.floor(duration / (pct || 1)));
    const timer = setInterval(() => {
        current = Math.min(current + 1, pct);
        pctEl.textContent = `${current}%`;
        if (current >= pct) clearInterval(timer);
    }, step);
}


// ─── Feature breakdown ───────────────────────────────────────
const FEATURE_RANGES = {
    glucose:      { label: 'Glucose',       min: 0, max: 300, warn: 140 },
    bmi:          { label: 'BMI',           min: 0, max: 70,  warn: 30  },
    age:          { label: 'Age',           min: 21, max: 90, warn: 50  },
    bloodPressure:{ label: 'Blood Pressure',min: 0, max: 200, warn: 90  },
    insulin:      { label: 'Insulin',       min: 0, max: 846, warn: 300 },
    pregnancies:  { label: 'Pregnancies',   min: 0, max: 20,  warn: 6   },
    diabetesPedigreeFunction: { label: 'Pedigree Score', min: 0.08, max: 2.5, warn: 1.0 },
    skinThickness:{ label: 'Skin Thickness',min: 0, max: 99,  warn: 60  },
};

function renderBreakdown(inputs, isHigh) {
    const container = document.getElementById('breakdown-bars');
    container.innerHTML = '';

    const entries = Object.entries(FEATURE_RANGES);
    entries.forEach(([key, cfg]) => {
        const val = inputs[key] ?? 0;
        const pct = Math.min(100, Math.max(0, ((val - cfg.min) / (cfg.max - cfg.min)) * 100));
        const isWarn = val >= cfg.warn && val > 0;
        const colour = isWarn ? 'var(--risk-high)' : 'var(--teal)';

        const row = document.createElement('div');
        row.className = 'breakdown-row';
        row.innerHTML = `
            <span class="breakdown-name">${cfg.label}</span>
            <div class="breakdown-bar-bg">
                <div class="breakdown-bar-fill" style="width:0%;background:${colour}" data-pct="${pct}"></div>
            </div>
            <span class="breakdown-val">${val}</span>`;
        container.appendChild(row);
    });

    // Animate bars with stagger
    requestAnimationFrame(() => {
        container.querySelectorAll('.breakdown-bar-fill').forEach((bar, i) => {
            setTimeout(() => { bar.style.width = `${bar.dataset.pct}%`; }, i * 60);
        });
    });
}


// ─── Clinical Recommendations ────────────────────────────────
function renderRecommendations(inputs, isHigh) {
    const list = document.getElementById('recs-list');
    list.innerHTML = '';

    const recs = [];

    if (isHigh) {
        recs.push({ icon: '🏥', title: 'Specialist Referral', body: 'Schedule an endocrinologist appointment for HbA1c and fasting plasma glucose tests.' });
    }
    if (inputs.glucose >= 140) {
        recs.push({ icon: '🍽️', title: 'Glycemic Diet Control', body: `Glucose at ${inputs.glucose} mg/dL. Reduce refined carbohydrates and sugary beverages immediately.` });
    }
    if (inputs.bmi >= 25) {
        const cat = inputs.bmi >= 30 ? 'Obese' : 'Overweight';
        recs.push({ icon: '⚖️', title: 'Weight Management', body: `BMI ${inputs.bmi} (${cat}). Target a 5–10% body weight reduction through diet and exercise.` });
    }
    if (inputs.bloodPressure >= 90) {
        recs.push({ icon: '❤️', title: 'Blood Pressure Control', body: `Diastolic BP ${inputs.bloodPressure} mmHg indicates hypertension. Monitor daily and reduce sodium.` });
    }
    if (inputs.age >= 45 && isHigh) {
        recs.push({ icon: '📅', title: 'Age-Related Screening', body: 'Patients over 45 with elevated risk should undergo biannual metabolic panels.' });
    }
    if (inputs.pregnancies >= 5) {
        recs.push({ icon: '🧬', title: 'Gestational History', body: 'History of multiple pregnancies increases lifetime T2D risk. Maintain regular checkups.' });
    }

    // Pad with general advice
    if (!isHigh && recs.length < 2) {
        recs.push({ icon: '🏃', title: 'Stay Active', body: 'Maintain ≥150 min/week of moderate aerobic activity to preserve insulin sensitivity.' });
        recs.push({ icon: '🩺', title: 'Annual Screening', body: 'Routine blood panels annually will keep glycemic markers in check.' });
    }
    if (isHigh && recs.length < 2) {
        recs.push({ icon: '💊', title: 'Lifestyle Intervention', body: 'Structured lifestyle interventions can reduce T2D onset risk by up to 58% (DPP Study).' });
    }

    recs.forEach(({ icon, title, body }) => {
        const li = document.createElement('li');
        li.innerHTML = `<span class="rec-icon">${icon}</span><span class="rec-body"><strong>${title}:</strong> ${body}</span>`;
        list.appendChild(li);
    });
}


// ─── Helpers ─────────────────────────────────────────────────
function showView(id) {
    ['view-idle','view-loading','view-result'].forEach(v => {
        const el = document.getElementById(v);
        if (el) el.classList.toggle('hidden', v !== id);
    });
}

function resetView() {
    showView('view-idle');
    document.getElementById('results-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

const delay = ms => new Promise(r => setTimeout(r, ms));
