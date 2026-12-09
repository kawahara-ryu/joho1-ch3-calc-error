/**
 * 限界ポンコツ電卓 ～コンピュータの言い訳裁判所～ (main.js)
 * 高校「情報I」第3章 体験シミュレーター ＋ 見開き共通テスト演習 ＋ LegoSuite全マシマシ完全体
 */

// ==================== 1. 独立音声エンジン（BGM初期OFF / SE初期ON / preload="none"） ====================
class CourtSound {
    constructor() {
        this.ctx = null;
        this.bgmEnabled = false;
        this.seEnabled = true;
        this.currentScene = 'title';
        this.bgmTitle = this._makeAudio('./bgm_title.mp3', 0.26);
        this.bgmMain = this._makeAudio('./bgm_main.mp3', 0.22);
    }

    _makeAudio(src, vol) {
        try {
            const a = new Audio();
            a.preload = 'none';
            a.loop = true;
            a.volume = vol;
            a.src = src;
            return a;
        } catch (_) {
            return null;
        }
    }

    initCtx() {
        if (!this.ctx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) this.ctx = new Ctx();
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
    }

    setScene(scene) {
        this.currentScene = scene;
        if (!this.bgmEnabled) return;
        const target = scene === 'main' ? this.bgmMain : this.bgmTitle;
        const other = scene === 'main' ? this.bgmTitle : this.bgmMain;
        if (other && !other.paused) other.pause();
        if (target && target.paused) target.play().catch(() => {});
    }

    toggleBgm(btn) {
        this.bgmEnabled = !this.bgmEnabled;
        if (btn) {
            btn.textContent = this.bgmEnabled ? '🎵 BGM:ON' : '🎵 BGM:OFF';
            btn.classList.toggle('is-on', this.bgmEnabled);
        }
        if (this.bgmEnabled) {
            this.initCtx();
            this.setScene(this.currentScene);
        } else {
            if (this.bgmTitle && !this.bgmTitle.paused) this.bgmTitle.pause();
            if (this.bgmMain && !this.bgmMain.paused) this.bgmMain.pause();
        }
    }

    toggleSe(btn) {
        this.seEnabled = !this.seEnabled;
        if (btn) {
            btn.textContent = this.seEnabled ? '🔊 SE:ON' : '🔇 SE:OFF';
            btn.classList.toggle('is-on', this.seEnabled);
        }
        if (this.seEnabled) this.playClick();
    }

    playTone(freq, duration = 0.12, type = 'sine', gainVal = 0.18) {
        if (!this.seEnabled) return;
        this.initCtx();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, now);
            g.gain.setValueAtTime(gainVal, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + duration);
            osc.connect(g);
            g.connect(this.ctx.destination);
            osc.start(now);
            osc.stop(now + duration);
        } catch (_) {}
    }

    playClick() { this.playTone(760, 0.05, 'square', 0.12); }

    playGavel() {
        this.playTone(210, 0.09, 'triangle', 0.28);
        setTimeout(() => this.playTone(130, 0.14, 'sawtooth', 0.22), 55);
    }

    playCut() {
        this.playTone(1900, 0.045, 'triangle', 0.18);
        setTimeout(() => this.playTone(1500, 0.05, 'triangle', 0.16), 50);
    }

    playError() {
        this.playTone(165, 0.22, 'sawtooth', 0.2);
        setTimeout(() => this.playTone(115, 0.26, 'sawtooth', 0.22), 110);
    }

    playExplosion() {
        for (let i = 0; i < 6; i++) {
            setTimeout(() => this.playTone(110 + Math.random() * 110, 0.09, 'square', 0.18), i * 38);
        }
    }

    playSuccess() {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
            setTimeout(() => this.playTone(f, 0.12, 'triangle', 0.2), i * 55);
        });
    }

    playHarisen() {
        this.playTone(170, 0.09, 'sawtooth', 0.22);
        setTimeout(() => this.playTone(540, 0.11, 'square', 0.15), 45);
    }

    playFanfare() {
        const notes = [
            { f: 523.25, t: 0, d: 0.13 },
            { f: 659.25, t: 110, d: 0.13 },
            { f: 783.99, t: 220, d: 0.14 },
            { f: 1046.5, t: 350, d: 0.42 }
        ];
        notes.forEach(n => setTimeout(() => this.playTone(n.f, n.d, 'triangle', 0.24), n.t));
    }
}

const sound = new CourtSound();

// ==================== 2. アプリ状態管理 ====================
const state = {
    score: 0,
    combo: 0,
    maxCombo: 0,
    stage: 1,
    cleared: { 1: false, 2: false, 3: false, 4: false },
    s1: { calculated: false, cut: false, quizMounted: false, tapeTimer: null },
    s2: { calculated: false, quizMounted: false, showTrue: false },
    s3: { calculated: false, fixedOrder: false, quizMounted: false },
    s4: { testedOv: false, testedUn: false, quizMounted: false }
};

let calloutTimer = null;

function triggerFlash() {
    const f = document.getElementById('gavel-flash');
    if (!f) return;
    f.classList.add('fire');
    requestAnimationFrame(() => setTimeout(() => f.classList.remove('fire'), 45));
}

function showCallout(main, sub, isMiss = false) {
    const el = document.getElementById('judge-callout');
    const m = document.getElementById('judge-main');
    const s = document.getElementById('judge-sub');
    if (!el || !m || !s) return;
    m.textContent = main;
    s.textContent = sub;
    el.classList.toggle('miss', isMiss);
    el.classList.add('show');
    if (calloutTimer) clearTimeout(calloutTimer);
    calloutTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

function addScore(pts, title, sub) {
    state.score += pts;
    state.combo++;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    updateHud();
    if (title) showCallout(title, sub || `+${pts} PT`, false);
    if (window.calcSuite) window.calcSuite.syncVisuals();
}

function registerMiss(title, sub) {
    state.combo = 0;
    updateHud();
    if (title) showCallout(title, sub || 'もう一度確認しよう！', true);
}

function setMascotMsg(msg) {
    const el = document.getElementById('lab-mascot-msg');
    if (el) el.textContent = msg;
}

function updateHud() {
    const scEl = document.getElementById('hud-score');
    if (scEl) scEl.textContent = state.score.toLocaleString();
    const doneCnt = Object.values(state.cleared).filter(Boolean).length;
    const prEl = document.getElementById('hud-progress');
    if (prEl) prEl.textContent = `${doneCnt} / 4`;

    for (let i = 1; i <= 4; i++) {
        const tab = document.getElementById(`tab-stage-${i}`);
        const mk = document.getElementById(`mark-s${i}`);
        if (tab) {
            tab.classList.toggle('active', state.stage === i);
            tab.classList.toggle('cleared', state.cleared[i]);
        }
        if (mk) mk.textContent = state.cleared[i] ? '済' : '未';
    }
    const nxt = document.getElementById('btn-next-stage');
    if (nxt) {
        if (state.stage < 4) nxt.textContent = `第${state.stage + 1}公判へ進む ▶`;
        else nxt.textContent = doneCnt >= 4 ? '🏆 判決確定＆認定免許証を受け取る！' : '🏆 判決クリア画面を見る';
    }
    const prev = document.getElementById('btn-prev-stage');
    if (prev) prev.disabled = state.stage <= 1;
}

function switchScreen(name) {
    ['title', 'trial', 'clear'].forEach(id => {
        const el = document.getElementById(`screen-${id}`);
        if (el) el.classList.toggle('active', id === name);
    });
    sound.setScene(name === 'trial' ? 'main' : 'title');
    if (name === 'trial') {
        renderCurrentStage();
    } else if (name === 'clear' && window.calcSuite) {
        sound.playFanfare();
        window.calcSuite.mountClearExtras({
            licenseSlotId: 'clear-license-slot',
            karteSlotId: 'clear-karte-slot',
            stampChipId: 'stamp-synced-chip',
            passcodeSlotId: 'clear-passcode-slot',
            maxCombo: state.maxCombo
        });
    }
}

// ==================== 3. 各ステージ実演ロジック＆キーパッド描画 ====================
const STAGE_BADGES = {
    1: 'CASE 1: ROUNDING ERROR',
    2: 'CASE 2: CANCELLATION',
    3: 'CASE 3: LOSS OF INFO',
    4: 'CASE 4: OVER / UNDERFLOW'
};

function mountInlineQuiz(qElId, optsElId, qText, opts, ansIdx, onOk, onNg) {
    const qEl = document.getElementById(qElId);
    const wrap = document.getElementById(optsElId);
    if (!qEl || !wrap) return;
    qEl.textContent = qText;
    wrap.innerHTML = '';
    opts.forEach((txt, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chk-opt-btn';
        b.textContent = `${idx + 1}. ${txt}`;
        b.onclick = () => {
            if (idx === ansIdx) {
                b.classList.add('ok');
                wrap.querySelectorAll('button').forEach(x => { x.disabled = true; });
                onOk();
            } else {
                b.classList.add('ng');
                onNg(txt);
            }
        };
        wrap.appendChild(b);
    });
}

function renderKeypad() {
    const pad = document.getElementById('calc-keypad');
    if (!pad) return;
    pad.innerHTML = '';

    const addBtn = (id, text, cls, disabled, fn) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = id;
        b.className = `ckey-btn ${cls}`;
        b.textContent = text;
        b.disabled = disabled;
        b.onclick = fn;
        pad.appendChild(b);
    };

    if (state.stage === 1) {
        addBtn('btn-s1-calc', '＝ 1.2 − 1.1 を計算', 'primary', false, runStage1Calc);
        addBtn('btn-s1-cut', '✂️ ハサミで丸める（切捨）', 'danger', !state.s1.calculated, runStage1Cut);
    } else if (state.stage === 2) {
        addBtn('btn-s2-calc', '＝ 12.34 − 12.33 を実行', 'primary full', false, runStage2Calc);
    } else if (state.stage === 3) {
        addBtn('btn-s3-calc', '＝ 10000 + 0.005 実行', 'primary', false, runStage3Calc);
        addBtn('btn-s3-fix', '🛡️ 小さい数先足し比較', '', !state.s3.calculated, runStage3Fix);
    } else if (state.stage === 4) {
        addBtn('btn-s4-ov', '💥 12345678 × 11 (最大超)', 'danger', false, runStage4Overflow);
        addBtn('btn-s4-un', '🕳️ 0.002 × 0.000001 (最小)', 'primary', false, runStage4Underflow);
    }
}

function renderCurrentStage() {
    for (let i = 1; i <= 4; i++) {
        const p = document.getElementById(`panel-stage-${i}`);
        const l = document.getElementById(`lcd-stage-${i}`);
        if (p) p.classList.toggle('active', state.stage === i);
        if (l) l.classList.toggle('active', state.stage === i);
    }
    const badge = document.getElementById('lcd-mode-badge');
    if (badge) badge.textContent = STAGE_BADGES[state.stage] || '';
    renderKeypad();
    updateHud();
}

// --- STAGE 1: 丸め誤差 ---
function runStage1Calc() {
    sound.playError();
    state.s1.calculated = true;
    const disp = document.getElementById('s1-display');
    const st = document.getElementById('s1-status-tag');
    const tape = document.getElementById('s1-binary-tape');
    const note = document.getElementById('s1-lcd-note');
    if (disp) { disp.textContent = '0.09999999999999987'; disp.classList.add('err'); }
    if (st) st.textContent = '無限ループ発生!';
    if (note) note.textContent = '🚨 0.1 は2進数で無限循環！下の「✂️ ハサミで丸める」を押せ！';

    if (state.s1.tapeTimer) clearInterval(state.s1.tapeTimer);
    const full = '0.00011001100110011001100110011001100110011...';
    if (tape) tape.textContent = '';
    let i = 0;
    state.s1.tapeTimer = setInterval(() => {
        if (tape && i < full.length && !state.s1.cut) {
            tape.textContent += full[i++];
        } else {
            clearInterval(state.s1.tapeTimer);
        }
    }, 24);
    setMascotMsg('ヒィィ！0.1を2進数にすると 0.000110011... って永遠に終わらないワン！ハサミで切るしかないワン！');
    renderKeypad();
}

function runStage1Cut() {
    if (!state.s1.calculated) return;
    sound.playCut();
    triggerFlash();
    state.s1.cut = true;
    if (state.s1.tapeTimer) clearInterval(state.s1.tapeTimer);
    const tape = document.getElementById('s1-binary-tape');
    const st = document.getElementById('s1-status-tag');
    const note = document.getElementById('s1-lcd-note');
    if (tape) {
        tape.innerHTML = '<span class="kept">0.0001100110011001</span><span class="cut-mark">✂️|</span><span class="dropped">100110011001100...</span>';
    }
    if (st) st.textContent = '丸め切断完了';
    if (note) note.textContent = '✂️ 途中で切り捨てた端数のせいで 0.1 からズレた！これが「丸め誤差」！';
    setMascotMsg('チョンパしたワン！メモリ枠に収めるため途中で丸めた端数が「丸め誤差」の正体だワン！クイズを裁くワン！');

    if (!state.s1.quizMounted) {
        state.s1.quizMounted = true;
        mountInlineQuiz(
            's1-quiz-q', 's1-quiz-opts',
            '⚖️ 判決クイズ：丸め誤差なしでピタッと有限の2進小数で表せる10進数はどれ？',
            ['0.1（10進）', '0.2（10進）', '0.3（10進）', '0.75（10進）'],
            3,
            () => {
                state.cleared[1] = true;
                sound.playGavel();
                sound.playSuccess();
                triggerFlash();
                addScore(350, '🔨 第1公判 判決確定!!', '0.75 = 0.5+0.25 = 0.11(2) は有限小数 +350');
                setMascotMsg('お見事ワン！0.75 = 1/2 + 1/4 = 0.11(2) だからピタッと止まるワン！0.1/0.2/0.3は無限循環だワン！');
            },
            () => {
                sound.playHarisen();
                registerMiss('異議あり！循環小数だワン！', '1/2(0.5) や 1/4(0.25) の足し算で作れる数を選ぼう！');
            }
        );
    }
}

// STAGE 1 おまけ：2進有限小数チェッカー
const BIN_DEC_MAP = {
    '0.5':   '✅ 0.5(10) ＝ 0.1(2) ［1/2 ➔ 有限小数！丸め誤差なし！］',
    '0.25':  '✅ 0.25(10) ＝ 0.01(2) ［1/4 ➔ 有限小数！丸め誤差なし！］',
    '0.625': '✅ 0.625(10) ＝ 0.101(2) ［1/2 + 1/8 ➔ 有限小数！誤差なし！］',
    '0.1':   '⚠️ 0.1(10) ＝ 0.0001100110011...(2) ［無限循環小数 ➔ 丸め誤差あり！］',
    '0.2':   '⚠️ 0.2(10) ＝ 0.0011001100110...(2) ［無限循環小数 ➔ 丸め誤差あり！］'
};
document.querySelectorAll('#s1-checker-btns .chk-mini-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        sound.playClick();
        document.querySelectorAll('#s1-checker-btns .chk-mini-btn').forEach(b => b.classList.toggle('active', b === btn));
        const rd = document.getElementById('s1-checker-read');
        if (rd) rd.textContent = BIN_DEC_MAP[btn.dataset.dec] || '';
    });
});

// --- STAGE 2: 桁落ち誤差 ---
function runStage2Calc() {
    sound.playError();
    state.s2.calculated = true;
    const chassis = document.getElementById('calc-chassis');
    if (chassis) {
        chassis.classList.remove('shake');
        void chassis.offsetWidth;
        chassis.classList.add('shake');
    }
    const bars = document.querySelectorAll('#s2-gauge-bars .g-bar');
    bars.forEach((b, idx) => {
        b.classList.remove('on', 'warn');
        if (idx === 0) b.classList.add('warn');
    });
    const gNum = document.getElementById('s2-gauge-num');
    const rRow = document.getElementById('s2-result-row');
    const note = document.getElementById('s2-lcd-note');
    if (gNum) gNum.textContent = '1桁!! (自信喪失)';
    if (rRow) rRow.innerHTML = '<span style="color:#991B1B;">&nbsp;0.01</span><small style="color:#991B1B;">(有効数字が1桁へ激減!!)</small>';
    if (note) note.textContent = '📉 上の「12.3」が打ち消し合って有効数字が4桁→1桁へ崩壊！これが「桁落ち」！';
    setMascotMsg('あわわ…上の桁が全部消えて自信が1桁になっちゃったワン…これが「桁落ち誤差」だワン！');

    if (!state.s2.quizMounted) {
        state.s2.quizMounted = true;
        mountInlineQuiz(
            's2-quiz-q', 's2-quiz-opts',
            '⚖️ 判決クイズ：桁落ち誤差が発生する原因として最も適当なものはどれ？',
            [
                '近い大きさの数どうしの引き算で有効桁が減る',
                '大きい数と小さい数の足し算で小さい数が消える',
                '計算結果が最大値を超えて桁があふれてしまう',
                '計算結果が最小値より小さくなり0扱いになる'
            ],
            0,
            () => {
                state.cleared[2] = true;
                sound.playGavel();
                sound.playSuccess();
                triggerFlash();
                addScore(350, '🔨 第2公判 判決確定!!', '近い値の引き算＝桁落ち 完全認定 +350');
                setMascotMsg('その通りワン！「近い値どうしの引き算で有効数字が減る＝桁落ち」だワン！');
            },
            () => {
                sound.playHarisen();
                registerMiss('別の誤差と混ざってるワン！', '12.34 − 12.33 は「近い大きさの数どうしの引き算」だワン！');
            }
        );
    }
}

const trueCmpBtn = document.getElementById('btn-s2-true-cmp');
if (trueCmpBtn) {
    trueCmpBtn.addEventListener('click', () => {
        sound.playClick();
        state.s2.showTrue = !state.s2.showTrue;
        const rd = document.getElementById('s2-true-read');
        if (rd) {
            rd.textContent = state.s2.showTrue
                ? '⚠️ 真値 12.344 − 12.325 ＝ 0.019 なのに、4桁丸め後の 12.34 − 12.33 ＝ 0.01 はなんと約47%も誤差が出る！'
                : '丸め前の真値：12.344 − 12.325 ＝ 0.019（電卓の 0.01 と約2倍もズレる！）';
        }
    });
}

// --- STAGE 3: 情報落ち ---
function runStage3Calc() {
    sound.playError();
    state.s3.calculated = true;
    const disp = document.getElementById('s3-display');
    const st = document.getElementById('s3-status-tag');
    const note = document.getElementById('s3-lcd-note');
    if (disp) { disp.textContent = '10000 （+0.005 が消滅!!）'; disp.classList.add('err'); }
    if (st) st.textContent = '小さい数が消失!';
    if (note) note.textContent = '🕳️ 有効数字4桁の枠に入らず 0.005 が丸ごと切捨て！これが「情報落ち」！';
    document.querySelectorAll('#s3-digit-slots .d-slot.drop').forEach(s => s.classList.add('erased'));
    setMascotMsg('うわあ！10000 に 0.005 を足したのに 10000 のままだワン！小さい数が飲み込まれる「情報落ち」だワン！');
    renderKeypad();

    if (!state.s3.quizMounted) {
        state.s3.quizMounted = true;
        mountInlineQuiz(
            's3-quiz-q', 's3-quiz-opts',
            '⚖️ 判決クイズ：テスト最頻出混同！「桁落ち」と「情報落ち」の正しい組合せは？',
            [
                '桁落ち＝近い数の減算 ／ 情報落ち＝大小差の加減',
                '桁落ち＝大小差の加減 ／ 情報落ち＝近い数の減算',
                '桁落ち＝最大値超え ／ 情報落ち＝最小値未満消滅',
                '桁落ち＝無限小数の切捨 ／ 情報落ち＝桁あふれだ'
            ],
            0,
            () => {
                state.cleared[3] = true;
                sound.playGavel();
                sound.playSuccess();
                triggerFlash();
                addScore(350, '🔨 第3公判 判決確定!!', '桁落ち vs 情報落ち 完全識別 +350');
                setMascotMsg('完璧ワン！近い数どうしの引き算＝桁落ち、大小差が激しい足し算＝情報落ち！これで二度と混同しないワン！');
            },
            () => {
                sound.playHarisen();
                registerMiss('逆または別物だワン！', '桁落ち＝12.34−12.33(近い数)、情報落ち＝10000+0.005(大小差)！');
            }
        );
    }
}

function runStage3Fix() {
    sound.playSuccess();
    const disp = document.getElementById('s3-display');
    const st = document.getElementById('s3-status-tag');
    const note = document.getElementById('s3-lcd-note');
    if (disp) { disp.textContent = '10000 + (0.005×2000) = 10010'; disp.classList.remove('err'); }
    if (st) st.textContent = '回避テク成功!';
    if (note) note.textContent = '✅ 小さい数どうしを先に足して「10」にしてから足せば、情報落ちを防げる！';
    setMascotMsg('おおっ！小さい数を先にまとめてから大きい数に足せば 10010 になるワン！プロの裏ワザだワン！');
}

// --- STAGE 4: オーバーフロー＆アンダーフロー ---
function spawnFallingDigits(str) {
    const disp = document.getElementById('s4-display');
    if (!disp) return;
    const rect = disp.getBoundingClientRect();
    for (let i = 0; i < str.length; i++) {
        const span = document.createElement('span');
        span.className = 'falling-digit';
        span.textContent = str[i];
        const baseX = rect.left + 20 + i * 24;
        const baseY = rect.top + 10;
        span.style.left = `${baseX}px`;
        span.style.top = `${baseY}px`;
        document.body.appendChild(span);

        const drift = (Math.random() - 0.5) * 180;
        const dur = 1500;
        let start = null;
        const anim = (ts) => {
            if (!start) start = ts;
            const t = (ts - start) / dur;
            if (t < 1) {
                span.style.transform = `translate(${drift * t}px, ${t * t * 520}px) rotate(${t * 540}deg)`;
                span.style.opacity = String(1 - t * 0.85);
                requestAnimationFrame(anim);
            } else {
                span.remove();
            }
        };
        requestAnimationFrame(anim);
    }
}

function checkStage4Unlock() {
    const cnt = (state.s4.testedOv ? 1 : 0) + (state.s4.testedUn ? 1 : 0);
    if (cnt < 2) {
        const q = document.getElementById('s4-quiz-q');
        if (q) q.textContent = `🔒 もう片方のボタンも押して両方比べよう！（${cnt}/2）`;
        return;
    }
    if (!state.s4.quizMounted) {
        state.s4.quizMounted = true;
        mountInlineQuiz(
            's4-quiz-q', 's4-quiz-opts',
            '⚖️ 最終判決（2025共テ模試型）：4bit 2の補数(-8〜+7)で 3 + 6 が -7 に反転する現象は？',
            ['丸め誤差', '桁落ち誤差', 'オーバーフロー', 'アンダーフロー'],
            2,
            () => {
                state.cleared[4] = true;
                sound.playGavel();
                sound.playFanfare();
                triggerFlash();
                addScore(500, '🔨 全4公判 判決完了!!', '4大誤差＋2の補数桁あふれ完全制覇 +500');
                setMascotMsg('全4公判コンプリートだワン！！右下のボタンから判決認定免許証を受け取るワン！');
            },
            () => {
                sound.playHarisen();
                registerMiss('落ち着いて確認だワン！', '表現できる最大値(+7)を超えてしまったのが原因だワン！');
            }
        );
    }
}

function runStage4Overflow() {
    sound.playExplosion();
    state.s4.testedOv = true;
    const chassis = document.getElementById('calc-chassis');
    if (chassis) { chassis.classList.remove('shake'); void chassis.offsetWidth; chassis.classList.add('shake'); }
    const disp = document.getElementById('s4-display');
    const st = document.getElementById('s4-status-tag');
    const pill = document.getElementById('s4-ov-pill');
    const note = document.getElementById('s4-lcd-note');
    if (disp) { disp.textContent = 'E [OVERFLOW] 9桁爆発!'; disp.classList.add('err'); }
    if (st) st.textContent = 'MAX 8桁超過!';
    if (pill) { pill.textContent = '💥 オーバーフロー：確認済'; pill.classList.add('done'); }
    if (note) note.textContent = '💥 135802458 は9桁！8桁の最大値を超えて溢れた＝オーバーフロー！';
    spawnFallingDigits('135802458');
    setMascotMsg('キャパオーバーで数字が画面からこぼれ落ちたワン！最大値超えが「オーバーフロー」だワン！');
    checkStage4Unlock();
}

function runStage4Underflow() {
    sound.playError();
    state.s4.testedUn = true;
    const disp = document.getElementById('s4-display');
    const st = document.getElementById('s4-status-tag');
    const pill = document.getElementById('s4-un-pill');
    const note = document.getElementById('s4-lcd-note');
    if (disp) { disp.textContent = '0.0000000 [UNDERFLOW]'; disp.classList.add('err'); }
    if (st) st.textContent = 'MIN 最小値未満!';
    if (pill) { pill.textContent = '🕳️ アンダーフロー：確認済'; pill.classList.add('done'); }
    if (note) note.textContent = '🕳️ 0.000000002 は小さすぎて8桁に入らず0扱い＝アンダーフロー！';
    setMascotMsg('小さすぎて電卓の底から消えて 0 になっちゃったワン！最小値未満が「アンダーフロー」だワン！');
    checkStage4Unlock();
}

// ステージ切替
document.querySelectorAll('.stage-tab').forEach(t => {
    t.addEventListener('click', () => {
        sound.playClick();
        state.stage = Number(t.dataset.stage);
        renderCurrentStage();
    });
});
const prevStageBtn = document.getElementById('btn-prev-stage');
if (prevStageBtn) {
    prevStageBtn.addEventListener('click', () => {
        if (state.stage > 1) { sound.playClick(); state.stage--; renderCurrentStage(); }
    });
}
const nextStageBtn = document.getElementById('btn-next-stage');
if (nextStageBtn) {
    nextStageBtn.addEventListener('click', () => {
        sound.playClick();
        if (state.stage < 4) { state.stage++; renderCurrentStage(); }
        else switchScreen('clear');
    });
}

// ==================== 4. 虎の巻モーダル ====================
function openGuideModal() {
    sound.playClick();
    let bd = document.getElementById('calc-guide-modal');
    if (!bd) {
        bd = document.createElement('div');
        bd.id = 'calc-guide-modal';
        bd.className = 'lego-modal-backdrop';
        bd.innerHTML = `
            <div class="lego-modal-window lego-modal-wide" role="dialog" aria-modal="true">
                <div class="lego-modal-header">
                    <h3>📖 計算と誤差 ＆ 浮動小数点数 必勝虎の巻</h3>
                    <button type="button" class="lego-modal-close" data-close="1">✖</button>
                </div>
                <div class="lego-modal-body" style="display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:12px;">
                    <div class="ls-rescue-card">
                        <strong>① 丸め誤差 ＆ 2進有限小数</strong>
                        ・0.1(10)＝0.000110011...(2) のように無限循環小数を有限桁で切捨/切上すると発生。<br>
                        ・<b>1/2(0.5), 1/4(0.25), 1/8(0.125)</b> の和で表せる小数（0.75, 0.625等）は誤差ゼロ！
                    </div>
                    <div class="ls-rescue-card">
                        <strong>② 桁落ち vs 情報落ち（超頻出！）</strong>
                        ・<b>桁落ち</b>：近い大きさの数どうしの<b>引き算</b>（12.34 − 12.33）で有効数字が激減。<br>
                        ・<b>情報落ち</b>：極端に大きい数＋小さい数（10000 + 0.005）で小さい数が無視される。<b>小さい数から先に足す</b>と回避！
                    </div>
                    <div class="ls-rescue-card">
                        <strong>③ オーバーフロー vs アンダーフロー</strong>
                        ・<b>オーバーフロー</b>：最大値超過（8桁超えや、4bit 2の補数で 3+6=-7 になる符号反転）。<br>
                        ・<b>アンダーフロー</b>：最小値未満で 0 扱いになる（0.002 × 0.000001）。
                    </div>
                    <div class="ls-rescue-card">
                        <strong>④ 浮動小数点数（IEEE 754 32bit）</strong>
                        ・<b>符号部 S(1bit) ＋ 指数部 E(8bit) ＋ 仮数部 M(23bit) ＝ 32bit</b>。<br>
                        ・値 ＝ (-1)<sup>S</sup> × 1.M × 2<sup>(E - 127)</sup>（広い範囲の実数を表現可能！）
                    </div>
                </div>
                <div class="lego-modal-footer">
                    <button type="button" class="lego-tab-btn" data-close="1">閉じる</button>
                </div>
            </div>`;
        document.body.appendChild(bd);
        bd.addEventListener('click', (e) => {
            if (e.target === bd || e.target.dataset.close === '1') {
                sound.playClick();
                bd.classList.remove('active');
            }
        });
    }
    bd.classList.add('active');
}

// ==================== 5. LegoSuite 全マシマシ完全体統合 ====================
const calcSuite = LegoSuite.create({
    appId: 'ch3-calc-error',
    appTitle: '限界ポンコツ電卓 ～コンピュータの言い訳裁判所～',
    unitTitle: '計算と誤差＆浮動小数点数',
    shortUnit: '計算誤差',
    chapter: 3,
    charName: '虚無柴犬＆ハムスター裁判長',
    mascotSrc: './calc_shiba_avatar.jpg',
    mascotQuote: '近い数の引き算は桁落ち、大小差は情報落ち、0.1は2進で無限循環！これだけ押さえれば勝訴だワン！',
    passcode: '電卓の言い訳を聞いてたらハサミで丸めたくなった',
    sound,
    showBitHelper: true,
    getScore: () => state.score,
    addScore,
    onMiss: registerMiss,
    jobLadder: [
        { minScore: 0, title: '時給1,100円 傍聴アルバイト' },
        { minScore: 900, title: '丸め誤差専門弁護人' },
        { minScore: 2200, title: 'IEEE754 主席検察官' },
        { minScore: 4000, title: '名誉コタツ最高裁長官' }
    ],
    epithets: [
        '無限2進小数を一刀両断するハサミ職人',
        '桁落ちと情報落ちを秒で見抜く名裁判長',
        'IEEE754の32ビットを暗算する法廷の鬼',
        'オーバーフローを絶対に許さない虚無柴犬'
    ],
    onSyncVisuals: (accEmoji, jobTitle) => {
        document.querySelectorAll('.js-char-acc').forEach(el => { el.textContent = accEmoji; });
        document.querySelectorAll('.js-char-job').forEach(el => { el.textContent = jobTitle; });
        const hj = document.getElementById('hud-job');
        if (hj) hj.textContent = jobTitle;
    },
    cramFormulas: [
        { head: '① 丸め誤差 ＆ 2進有限小数の見分け', body: '0.1・0.2・0.3は2進で無限循環小数！ 0.5(2^-1), 0.25(2^-2), 0.125(2^-3) の和で表せる数だけ有限！' },
        { head: '② 桁落ち vs 情報落ち（超頻出ペア）', body: '桁落ち＝近い数どうしの引き算で有効桁激減 ／ 情報落ち＝極端な大小差の加減（小さい数から足すと回避！）' },
        { head: '③ オーバーフロー vs アンダーフロー', body: '最大値超え(4bit 2の補数 3+6=-7等)＝オーバーフロー ／ 最小値未満で0扱い＝アンダーフロー' },
        { head: '④ IEEE 754 32bit 浮動小数点数', body: '符号S(1bit)＋指数E(8bit)＋仮数M(23bit) ＝ (-1)^S × 1.M × 2^(E-127)' }
    ],

    // 誤答パターン別『つまずき病名カルテ』
    diagnoseMistake: (q, chosenTxt) => {
        if (q.diagId === 'keta_joho') {
            return { id: 'kj_flip', name: '桁落ち・情報落ちあべこべ病', tip: '「近い数の引き算(12.34-12.33)＝桁落ち」「巨大数＋極小数(10000+0.005)＝情報落ち」をセットで記憶！' };
        }
        if (q.diagId === 'ov_un') {
            return { id: 'ou_flip', name: 'オーバー＆アンダー逆転病', tip: 'オーバー(上へ溢れる＝最大値超え)、アンダー(下へ潜る＝最小値未満で0化)！' };
        }
        if (q.diagId === 'bin_fin') {
            return { id: 'dec_bias', name: '10進有限＝2進有限思い込み病', tip: '10進で短い0.1でも2進では無限循環！0.5・0.25・0.125・0.0625の組み合わせだけ有限になる！' };
        }
        if (q.diagId === 'round_calc') {
            return { id: 'round_err', name: '2進小数丸め計算パニック病', tip: '小数第1位=0.5、第2位=0.25、第3位=0.125、第4位=0.0625！丸めた値と元の数の差の絶対値をとろう！' };
        }
        if (q.diagId === 'ieee') {
            return { id: 'ieee_mix', name: '浮動小数点・指数仮数混同病', tip: 'IEEE 754 (32bit) は 符号S(1)＋指数E(8)＋仮数M(23)！指数は2^(E-127)で桁を動かす！' };
        }
        return { id: 'calc_core', name: '数値計算うっかり病', tip: '各誤差が起きる「式のパターン」を虎の巻で10秒だけ確認しよう！' };
    },

    // 厳選2類題（見開き2カラム共通テスト実戦演習）
    problemSets: [
        {
            shortName: '類題1（基本）：4大誤差の識別＆2の補数桁あふれ編',
            badge: '7空欄 · 教科書＆2025第1回模試型',
            rescueSteps: [
                { head: 'STEP 1：丸め＆2進有限小数', body: '0.1等は2進で無限循環 → 途中切捨で<b>丸め誤差</b>。<code>0.5 / 0.25 / 0.125</code> の和（例：0.625）だけ有限！' },
                { head: 'STEP 2：桁落ち vs 情報落ち', body: '近い数の引き算＝<b>桁落ち</b>、大きい数＋小さい数＝<b>情報落ち</b>（回避は<b>小さい数から足す</b>）。' },
                { head: 'STEP 3：オーバー vs アンダー', body: '最大値超過（4bit 3+6=-7等）＝<b>オーバーフロー</b>、最小値未満で0＝<b>アンダーフロー</b>。' }
            ],
            passageHtml: `
                <p>コンピュータは有限のビット数で数値を扱うため、<strong>図1・表1</strong>のような計算誤差が生じる。10進数の <code>0.1</code> は2進数で無限循環小数になるため、有限桁で丸める際に <span class="ls-blank-chip" id="ls-chip-0">ア</span> が生じる。一方、表1の中で2進有限小数で表せるのは <span class="ls-blank-chip" id="ls-chip-1">イ</span> である。</p>

                <div class="ls-figure-box">
                    <div class="ls-figure-title">⚖️ 図1：0.1の2進無限ループ切断 ＆ 表1：2進有限小数の見分け表</div>
                    <div class="ls-img-figure">
                        <img src="./calc_court_hero.jpg" alt="誤差裁判所の法廷" class="ls-img-thumb">
                        <div class="ls-code-mock">0.1(10) = 0.0001100110011...（無限ループ！）
          ▲ ここでハサミ切断 ➔ ［ア］発生！
0.625   = 0.5 + 0.125 = 0.101(2)（ピタッと有限！）</div>
                    </div>
                    <table class="ls-table" style="margin-top:6px;">
                        <thead><tr><th>10進小数</th><th>2のマイナス乗での分解</th><th>2進小数表現</th><th>誤差の有無</th></tr></thead>
                        <tbody>
                            <tr><td>0.1 / 0.2 / 0.3</td><td>分解不可（分母に5が残る）</td><td>0.000110011...（循環）</td><td>［ア］発生</td></tr>
                            <tr><td class="hl-blank">［イ］</td><td>2<sup>-1</sup>(0.5) + 2<sup>-3</sup>(0.125)</td><td>0.101(2)（3桁で終了）</td><td>誤差ゼロ!</td></tr>
                        </tbody>
                    </table>
                </div>

                <div class="ls-figure-box">
                    <div class="ls-figure-title">🔬 図2：桁落ち vs 情報落ち（有効数字4桁電卓での発生メカニズム比較）</div>
                    <div class="ls-fig-grid2">
                        <div class="ls-fig-sub">
                            <div class="ls-fig-cap">現象［ウ］：近い数どうしの引き算</div>
                            <div class="ls-svg-dark">
                                <svg viewBox="0 0 210 92" role="img" aria-label="桁落ちメカニズム図">
                                    <text x="12" y="22" fill="#E2E8F0" font-family="JetBrains Mono" font-size="12" font-weight="800">  12.34  (有効4桁)</text>
                                    <text x="12" y="42" fill="#E2E8F0" font-family="JetBrains Mono" font-size="12" font-weight="800">- 12.33  (有効4桁)</text>
                                    <line x1="10" y1="50" x2="195" y2="50" stroke="#94A3B8" stroke-width="1.5"/>
                                    <text x="12" y="70" fill="#FB7185" font-family="JetBrains Mono" font-size="13" font-weight="900">=  0.01  (有効1桁!)</text>
                                    <text x="105" y="86" fill="#FECDD3" font-size="9.5" font-weight="800" text-anchor="middle">上位桁が相殺し有効数字が激減</text>
                                </svg>
                            </div>
                        </div>
                        <div class="ls-fig-sub">
                            <div class="ls-fig-cap">現象［エ］：極端な大小差の足し算</div>
                            <div class="ls-svg-dark">
                                <svg viewBox="0 0 210 92" role="img" aria-label="情報落ちメカニズム図">
                                    <rect x="12" y="10" width="114" height="52" rx="5" fill="#0F172A" stroke="#38BDF8" stroke-width="1.5"/>
                                    <rect x="130" y="10" width="68" height="52" rx="5" fill="rgba(251,113,133,0.18)" stroke="#FB7185" stroke-dasharray="3 2"/>
                                    <text x="20" y="29" fill="#E2E8F0" font-family="JetBrains Mono" font-size="11.5" font-weight="800">10000.</text>
                                    <text x="20" y="49" fill="#34D399" font-family="JetBrains Mono" font-size="11.5" font-weight="800">+   0.</text>
                                    <text x="137" y="49" fill="#FB7185" font-family="JetBrains Mono" font-size="11.5" font-weight="900">005 切捨</text>
                                    <text x="105" y="82" fill="#FEF08A" font-size="9.5" font-weight="800" text-anchor="middle">小さい数が枠外へこぼれ無視される</text>
                                </svg>
                            </div>
                        </div>
                    </div>
                </div>

                <p><strong>図2</strong>のとおり、近い数どうしの引き算で有効数字が激減する現象を <span class="ls-blank-chip" id="ls-chip-2">ウ</span> 、大小差の激しい加減算で小さい数が無視される現象を <span class="ls-blank-chip" id="ls-chip-3">エ</span> という。</p>

                <div class="ls-figure-box">
                    <div class="ls-figure-title">💥 表2：表現範囲の限界（オーバー vs アンダー）比較表</div>
                    <table class="ls-table">
                        <thead><tr><th>現象名</th><th>発生する計算例</th><th>起きること</th></tr></thead>
                        <tbody>
                            <tr><td class="hl-blank">［オ］</td><td>8桁超 <code>12345678×11</code> ／ 4bit 2の補数 <code>3+6=-7</code></td><td>表現できる最大値を超えて桁あふれ</td></tr>
                            <tr><td class="hl-blank">［カ］</td><td><code>0.002 × 0.000001 = 0.000000002</code></td><td>最小値より小さすぎて 0 扱い</td></tr>
                        </tbody>
                    </table>
                </div>

                <p><strong>表2</strong>の最大値超過現象を <span class="ls-blank-chip" id="ls-chip-4">オ</span> 、最小値未満で 0 扱いになる現象を <span class="ls-blank-chip" id="ls-chip-5">カ</span> という。なお、<span class="ls-blank-ref" data-ref="3">エ</span> を減らす工夫としては <span class="ls-blank-chip" id="ls-chip-6">キ</span> が有効である。</p>`,
            blanks: [
                {
                    label: 'ア', title: '無限循環小数を有限桁で切り捨て・丸める際に生じる誤差', diagId: 'bin_fin',
                    opts: ['丸め誤差', '桁落ち誤差', '情報落ち誤差', '打ち切り誤差'], ans: 0,
                    hint: '0.1(10) = 0.000110011...(2) をハサミで途中で丸めることで生じる誤差！',
                    exp: '有限桁に収めるため四捨五入・切り捨て・切り上げを行うことで生じる誤差を<strong>丸め誤差</strong>といいます。'
                },
                {
                    label: 'イ', title: '2進数に変換したとき有限小数で表せる（誤差が出ない）10進数', diagId: 'bin_fin',
                    opts: ['0.1', '0.2', '0.3', '0.625'], ans: 3,
                    hint: '2のマイナス乗（0.5, 0.25, 0.125）の足し算で作れる数はどれ？',
                    exp: '<strong>0.625</strong> = 0.5 + 0.125 = <code>0.101(2)</code> なのでピタッと有限小数！0.1, 0.2, 0.3 は無限循環小数です。'
                },
                {
                    label: 'ウ', title: '近い大きさの数どうしの引き算で有効数字が減る現象', diagId: 'keta_joho',
                    opts: ['丸め誤差', '桁落ち', '情報落ち', '桁あふれ'], ans: 1,
                    hint: '12.34 − 12.33 = 0.01 で有効数字が4桁→1桁に落ちた！',
                    exp: '近い値どうしの引き算で上位の桁が打ち消し合い有効数字が減る現象を<strong>桁落ち</strong>といいます。'
                },
                {
                    label: 'エ', title: '大きい数と極端に小さい数の加減算で小さい数が無視される現象', diagId: 'keta_joho',
                    opts: ['丸め誤差', '桁落ち', '情報落ち', '桁あふれ'], ans: 2,
                    hint: '10000 + 0.005 で 0.005 の「情報」が丸ごと抜け落ちた！',
                    exp: '桁数の差が大きい加減算で小さい数の情報が失われる現象を<strong>情報落ち</strong>といいます。'
                },
                {
                    label: 'オ', title: '最大値超過や4bit 2の補数で 3+6=-7 になる現象（2025第1回模試型）', diagId: 'ov_un',
                    opts: ['オーバーフロー', 'アンダーフロー', '打ち切り誤差', '量子化誤差'], ans: 0,
                    hint: '用意された表現範囲の「上（最大値）」をあふれてしまう現象！',
                    exp: '表現できる最大値を超える現象を<strong>オーバーフロー（桁あふれ）</strong>といいます。'
                },
                {
                    label: 'カ', title: '0.002 × 0.000001 のように最小値未満で0扱いになる現象', diagId: 'ov_un',
                    opts: ['オーバーフロー', 'アンダーフロー', '丸め処理誤差', '標本化誤差'], ans: 1,
                    hint: '表現できる最小値より「下（アンダー）」に潜り込んでしまう現象！',
                    exp: '絶対値が小さすぎて表現可能範囲を下回る現象を<strong>アンダーフロー</strong>といいます。'
                },
                {
                    label: 'キ', title: '情報落ちを減らすために有効な計算順序の工夫', diagId: 'keta_joho',
                    opts: [
                        '小さい数から先に足し合わせて大きくしていく',
                        '大きい数から順番に小さい数を足し合わせていく',
                        '先にすべての数から近い値を引き算しておく',
                        '途中の計算結果をすべて整数へ切り捨てておく'
                    ],
                    ans: 0,
                    hint: '小さい数どうしを先に合体させて桁を大きくしておけば、巨大数に飲み込まれない！',
                    exp: '<strong>小さい数から先に足し合わせて大きくしてから</strong>大きい数に足すことで情報落ちを防げます。'
                }
            ]
        },
        {
            shortName: '類題2（応用）：2進小数丸め計算＆IEEE754浮動小数点編',
            badge: '6空欄 · 2025第2・3回共テ模試型',
            rescueSteps: [
                { head: 'STEP 1：2進小数の重み', body: '小数第1位＝<b>0.5</b>、第2位＝<b>0.25</b>、第3位＝<b>0.125</b>、第4位＝<b>0.0625</b>。' },
                { head: 'STEP 2：丸め誤差の絶対値', body: '次の位が <code>0→切捨</code>、<code>1→切上</code>。元の数 <code>1.6875</code> と丸め後の差をとる！' },
                { head: 'STEP 3：IEEE 754 (32bit)', body: '<code>(-1)^S × 1.M × 2^(E - 127)</code>。E=128なら 2<sup>1</sup>=2、M=1000...なら 1.5！' }
            ],
            passageHtml: `
                <p><strong>表1</strong>のとおり、2進小数の各桁の重みは小数第1位から順に <code>0.5, 0.25, 0.125, 0.0625</code> である。したがって、10進数の <code>1.625</code>（<code>= 1 + 0.5 + 0.125</code>）を2進数で表すと <span class="ls-blank-chip" id="ls-chip-0">ア</span> となる。</p>

                <div class="ls-figure-box">
                    <div class="ls-figure-title">📏 表1：2進小数の重み表 ＆ 図1：1.6875 (= 1.1011₂) の丸め処理比較</div>
                    <table class="ls-table">
                        <thead><tr><th>桁の位</th><th>一の位 (2<sup>0</sup>)</th><th>小数第1位 (2<sup>-1</sup>)</th><th>小数第2位 (2<sup>-2</sup>)</th><th>小数第3位 (2<sup>-3</sup>)</th><th>小数第4位 (2<sup>-4</sup>)</th></tr></thead>
                        <tbody>
                            <tr><td><b>重み</b></td><td>1</td><td>0.5</td><td>0.25</td><td>0.125</td><td>0.0625</td></tr>
                            <tr><td><b>1.625 →［ア］</b></td><td>1</td><td>1</td><td>0</td><td>1</td><td>0</td></tr>
                            <tr><td><b>1.6875 (元)</b></td><td>1</td><td>1</td><td>0</td><td>1</td><td>1</td></tr>
                        </tbody>
                    </table>
                    <div class="ls-fig-grid2" style="margin-top:6px;">
                        <div class="ls-fig-sub">
                            <div class="ls-fig-cap">① 小数第1位までで丸め（第2位=0→切捨）</div>
                            <div class="ls-mini-note"><code>1.1 | 011</code> ➔ <b>1.1(2) = 1.5</b><br>誤差絶対値 |1.6875 − 1.5| ＝ <b>［イ］</b></div>
                        </div>
                        <div class="ls-fig-sub">
                            <div class="ls-fig-cap">② 小数第2位までで丸め（第3位=1→切上）</div>
                            <div class="ls-mini-note"><code>1.10 | 11</code> ➔ <b>1.11(2) = 1.75</b><br>誤差絶対値 |1.75 − 1.6875| ＝ <b>［ウ］</b></div>
                        </div>
                    </div>
                </div>

                <p><strong>図1</strong>の丸めルールで <code>1.6875</code> を小数第1位まで丸めた誤差の絶対値は <span class="ls-blank-chip" id="ls-chip-1">イ</span> 、小数第2位まで丸めた誤差の絶対値は <span class="ls-blank-chip" id="ls-chip-2">ウ</span> である。</p>

                <div class="ls-figure-box">
                    <div class="ls-figure-title">🧬 図2：IEEE 754 単精度浮動小数点数（32ビット）ビット割当構造図</div>
                    <div class="ls-svg-dark">
                        <svg viewBox="0 0 460 94" role="img" aria-label="IEEE 754 32ビット構造図">
                            <rect x="6" y="10" width="54" height="44" rx="6" fill="rgba(251,113,133,0.28)" stroke="#FB7185" stroke-width="2"/>
                            <text x="33" y="28" fill="#FECDD3" font-size="10" font-weight="900" text-anchor="middle">符号 S</text>
                            <text x="33" y="45" fill="#FFFFFF" font-family="JetBrains Mono" font-size="11" font-weight="900" text-anchor="middle">1 bit</text>

                            <rect x="66" y="10" width="144" height="44" rx="6" fill="rgba(250,204,21,0.22)" stroke="#FACC15" stroke-width="2"/>
                            <text x="138" y="28" fill="#FEF08A" font-size="10.5" font-weight="900" text-anchor="middle">［オ］ E（桁移動）</text>
                            <text x="138" y="45" fill="#FFFFFF" font-family="JetBrains Mono" font-size="11" font-weight="900" text-anchor="middle">8 bit（2^(E-127)）</text>

                            <rect x="216" y="10" width="238" height="44" rx="6" fill="rgba(34,211,238,0.2)" stroke="#22D3EE" stroke-width="2"/>
                            <text x="335" y="28" fill="#A5F3FC" font-size="10.5" font-weight="900" text-anchor="middle">仮数部 M（有効数字 1.M）</text>
                            <text x="335" y="45" fill="#FFFFFF" font-family="JetBrains Mono" font-size="11" font-weight="900" text-anchor="middle">23 bit（1000...0 → 0.5）</text>

                            <text x="33" y="74" fill="#FECDD3" font-family="JetBrains Mono" font-size="11" font-weight="900" text-anchor="middle">S = 0</text>
                            <text x="138" y="74" fill="#FEF08A" font-family="JetBrains Mono" font-size="11" font-weight="900" text-anchor="middle">E = 10000000 (128)</text>
                            <text x="335" y="74" fill="#A5F3FC" font-family="JetBrains Mono" font-size="11" font-weight="900" text-anchor="middle">M = 0.5 ➔ 公式値 ＝ ［カ］</text>
                        </svg>
                    </div>
                </div>

                <p>大きな数を扱う浮動小数点数では、10進数の <code>123000000</code> は <code>1.23 × 10</code><sup><span class="ls-blank-chip" id="ls-chip-3">エ</span></sup> と表せる。<strong>図2</strong>の IEEE 754（32ビット）において、数の大きさ（2の何乗か）を決める8ビット部分を <span class="ls-blank-chip" id="ls-chip-4">オ</span> といい、<code>S=0, E=128, M=0.5</code> が表す10進数は <span class="ls-blank-chip" id="ls-chip-5">カ</span> である。</p>`,
            blanks: [
                {
                    label: 'ア', title: '10進数の 1.625 を2進小数で表したもの', diagId: 'round_calc',
                    opts: ['1.011', '1.101', '1.110', '1.001'], ans: 1,
                    hint: '1.625 = 1 + 0.5(第1位:1) + 0(第2位:0) + 0.125(第3位:1)！',
                    exp: '1 + 1×0.5 + 0×0.25 + 1×0.125 = 1.625 より、2進小数は <strong>1.101</strong> です。'
                },
                {
                    label: 'イ', title: '1.6875 (1.1011) を2進小数第1位まで丸めた誤差の絶対値（2025第2回模試型）', diagId: 'round_calc',
                    opts: ['0.0625', '0.1250', '0.1875', '0.2500'], ans: 2,
                    hint: '丸め後は 1.1(2) = 1.5。元の数 1.6875 との差（1.6875 − 1.5）を計算しよう！',
                    exp: '|1.6875 − 1.5| = <strong>0.1875</strong>（＝0.125 + 0.0625）が丸め誤差の絶対値です！'
                },
                {
                    label: 'ウ', title: '1.6875 (1.1011) を2進小数第2位まで丸めた誤差の絶対値（2025第2回模試型）', diagId: 'round_calc',
                    opts: ['0.0625', '0.1250', '0.1875', '0.3125'], ans: 0,
                    hint: '第3位が1なので切上げて 1.11(2) = 1.75。|1.75 − 1.6875| を計算しよう！',
                    exp: '|1.75 − 1.6875| = <strong>0.0625</strong>！桁を1つ増やすと誤差が一気に小さくなります。'
                },
                {
                    label: 'エ', title: '123000000 = 1.23 × 10^n の指数 n（2025第3回模試型）', diagId: 'ieee',
                    opts: ['6', '7', '8', '9'], ans: 2,
                    hint: '1.23 の小数点を右に何桁動かすと 123000000 になる？指で数えてみよう！',
                    exp: '1.23 を 10<sup>8</sup>（1億）倍すると 123,000,000。よって指数は <strong>8</strong>！'
                },
                {
                    label: 'オ', title: 'IEEE 754 32bit で数の大きさ（2の何乗か）を決める8ビット部分', diagId: 'ieee',
                    opts: ['符号部', '指数部', '仮数部', '補数部'], ans: 1,
                    hint: '10^8 や 2^(E-127) の「右上の乗数（E）」を格納する部分の名前！',
                    exp: '符号部(S:1bit)が正負、<strong>指数部(E:8bit)</strong>が桁移動、仮数部(M:23bit)が有効数字の並びを担います。'
                },
                {
                    label: 'カ', title: 'S=0, E=128, M=0.5 の IEEE 754 が表す10進数（2025第3回模試型）', diagId: 'ieee',
                    opts: ['1.5', '2.0', '3.0', '6.0'], ans: 2,
                    hint: '公式 (-1)^0 × (1 + 0.5) × 2^(128 - 127) ＝ 1 × 1.5 × 2^1 を計算するだけ！',
                    exp: '<code>(-1)^0 × 1.5 × 2^(128-127) = 1.5 × 2 = 3.0</code>！公式に当てはめるだけで満点です！'
                }
            ]
        }
    ],

    // ① 脱力キャラの『盛大な勘違い答案』赤ペン添削（全3問）
    redPenCases: [
        {
            id: 'rp-bin01',
            tab: '答案1：0.1は有限小数？',
            intro: '虚無柴犬弁護人が「0.1は短いから2進でもピタッと表せる」と言い張っている！間違いをタップして論破せよ！',
            student: '🐕 答案提出者：虚無柴犬（言い訳中）',
            segments: [
                { text: '10進数の 0.5 は 2進数では 0.1(2) の有限小数になり、', isWrong: false },
                { text: '10進数の 0.1 もたった1桁なので2進数でも必ず有限小数になる！', isWrong: true },
                { text: 'よって丸め誤差が生じることはない。', isWrong: false }
            ],
            tsukkomiPrompt: '🖍️ 柴犬の10進バイアスにズバッと赤ペンを入れろ！',
            tsukkomiOpts: [
                '0.1は2進で無限循環小数になり途中で丸め誤差が出るよ！',
                '0.5も2進で無限循環小数になり途中で丸め誤差が出るよ！',
                '0.1は2進でも1桁だが桁落ちのせいで0.099になるよ！',
                '10進の有限小数はすべて2進では表せずオーバーするよ！'
            ],
            tsukkomiAns: 0,
            exp: '10進の <code>0.1</code> は2進では <code>0.000110011...</code> の<strong>無限循環小数</strong>！有限桁で丸めるため<strong>丸め誤差</strong>が生じます！',
            diag: { id: 'dec_bias', name: '10進有限＝2進有限思い込み病', tip: '0.1・0.2・0.3は2進で無限循環！0.5/0.25/0.125の和だけ有限！' }
        },
        {
            id: 'rp-kj',
            tab: '答案2：桁落ちと情報落ち',
            intro: 'ハムスター裁判長が寝ぼけて「桁落ち」と「情報落ち」を真逆に判決してしまった！間違いを指摘せよ！',
            student: '🐹 答案提出者：ハムスター裁判長（居眠り）',
            segments: [
                { text: '有効数字4桁の電卓で 10000 + 0.005 を計算すると 0.005 が消えるが、', isWrong: false },
                { text: 'このように大きい数と小さい数の加算で小さい数が消えるのを桁落ちという！', isWrong: true },
                { text: '対策として小さい数から先に足し合わせると誤差が減る。', isWrong: false }
            ],
            tsukkomiPrompt: '🖍️ 裁判長のあべこべ判決を正しく訂正せよ！',
            tsukkomiOpts: [
                '大小差で小さい数が消えるのは情報落ちで桁落ちは近い数の減算だよ！',
                '大小差で小さい数が消えるのは丸め誤差で桁落ちは最大値超えだよ！',
                '大小差で小さい数が消えるのはアンダーフローで桁落ちは切捨だよ！',
                '大小差で小さい数が消えるのは打ち切り誤差で桁落ちは乗算だよ！'
            ],
            tsukkomiAns: 0,
            exp: '大きい数＋小さい数で小さい数が消えるのが<strong>情報落ち</strong>！近い値どうしの引き算で有効数字が減るのが<strong>桁落ち</strong>です！',
            diag: { id: 'kj_flip', name: '桁落ち・情報落ちあべこべ病', tip: '近い数の引き算＝桁落ち ／ 大小差の足し算＝情報落ち！' }
        },
        {
            id: 'rp-ou',
            tab: '答案3：オーバー＆アンダー',
            intro: '虚無柴犬が極小の掛け算エラーを「オーバーフロー」と誤報告した！間違い箇所に赤ペンを入れろ！',
            student: '🐕 答案提出者：虚無柴犬（残業限界）',
            segments: [
                { text: '8桁の電卓で 12345678 × 11 を計算して最大値を超えるのはオーバーフローだが、', isWrong: false },
                { text: '0.002 × 0.000001 が最小値より小さくなり0扱いになるのもオーバーフローという！', isWrong: true },
                { text: 'これらはまとめて桁あふれ誤差と呼ばれる。', isWrong: false }
            ],
            tsukkomiPrompt: '🖍️ 最小値未満の正しい呼び名で論破せよ！',
            tsukkomiOpts: [
                '最小値より小さくなり0扱いになるのはアンダーフローというよ！',
                '最小値より小さくなり0扱いになるのは桁落ち誤差というよ！',
                '最小値より小さくなり0扱いになるのは情報落ち誤差というよ！',
                '最小値より小さくなり0扱いになるのは丸め処理誤差というよ！'
            ],
            tsukkomiAns: 0,
            exp: '最大値超えが<strong>オーバーフロー</strong>、最小値より小さくなり0扱いになるのが<strong>アンダーフロー</strong>です！',
            diag: { id: 'ou_flip', name: 'オーバー＆アンダー逆転病', tip: '最大超＝オーバー、最小未満＝アンダー！' }
        }
    ],

    // ⑤ 60秒スピード検定（動的ランダム生成）
    generateSpeedQ: () => {
        const mode = Math.floor(Math.random() * 5);
        const shuffleOpts = (opts, ansIdx) => {
            const correct = opts[ansIdx];
            const dists = opts.filter((_, i) => i !== ansIdx).sort(() => Math.random() - 0.5);
            const slot = Math.floor(Math.random() * opts.length);
            const res = [];
            let d = 0;
            for (let i = 0; i < opts.length; i++) res.push(i === slot ? correct : dists[d++]);
            return { opts: res, ans: slot };
        };

        if (mode === 0) {
            const qs = [
                { t: '1.2 − 1.1 が 0.099999... にズレる原因となる誤差は？', o: ['丸め誤差', '桁落ち', '情報落ち', 'アンダーフロー'], a: 0 },
                { t: '12.34 − 12.33 = 0.01 のように近い値の減算で有効桁が減る現象は？', o: ['桁落ち', '情報落ち', '丸め誤差', 'オーバーフロー'], a: 0 },
                { t: '10000 + 0.005 で 0.005 が無視されて消える現象は？', o: ['情報落ち', '桁落ち', '丸め誤差', 'オーバーフロー'], a: 0 },
                { t: '4bit 2の補数で 3 + 6 = -7 と最大値を超えてしまう現象は？', o: ['オーバーフロー', 'アンダーフロー', '桁落ち', '情報落ち'], a: 0 },
                { t: '0.002 × 0.000001 が最小値未満になり 0 扱いになる現象は？', o: ['アンダーフロー', 'オーバーフロー', '桁落ち', '丸め誤差'], a: 0 }
            ];
            const p = qs[Math.floor(Math.random() * qs.length)];
            return { tag: '誤差瞬時判定', text: p.t, ...shuffleOpts(p.o, p.a) };
        }
        if (mode === 1) {
            const fins = ['0.5', '0.25', '0.75', '0.125', '0.625', '0.375'];
            const pick = fins[Math.floor(Math.random() * fins.length)];
            const s = shuffleOpts([pick, '0.1', '0.2', '0.3'], 0);
            return { tag: '2進有限小数', text: '2進数に変換したとき丸め誤差なしで「有限小数」で表せるのは？', ...s };
        }
        if (mode === 2) {
            const bins = [
                { b: '0.1(2)', d: '0.5' }, { b: '0.01(2)', d: '0.25' },
                { b: '0.11(2)', d: '0.75' }, { b: '0.101(2)', d: '0.625' },
                { b: '1.1(2)', d: '1.5' }, { b: '1.11(2)', d: '1.75' }
            ];
            const p = bins[Math.floor(Math.random() * bins.length)];
            const others = bins.filter(x => x.d !== p.d).sort(() => Math.random() - 0.5).slice(0, 3).map(x => x.d);
            return { tag: '2進小数変換', text: `2進小数 ${p.b} を10進数で表すと？`, ...shuffleOpts([p.d, ...others], 0) };
        }
        if (mode === 3) {
            const qs = [
                { t: 'IEEE 754 (32bit) の符号部・指数部・仮数部のビット配分は？', o: ['1・8・23 bit', '1・7・24 bit', '2・8・22 bit', '8・8・16 bit'], a: 0 },
                { t: 'IEEE 754 で正負(+/-)を決める1ビットの部分は？', o: ['符号部', '指数部', '仮数部', '補数部'], a: 0 },
                { t: 'IEEE 754 で 2^(E-127) の桁移動を決める8ビットの部分は？', o: ['指数部', '符号部', '仮数部', 'ビット部'], a: 0 },
                { t: '情報落ちを減らすための計算順序として正しいのは？', o: ['小さい数から足す', '大きい数から足す', '先に引き算する', '整数に丸める'], a: 0 }
            ];
            const p = qs[Math.floor(Math.random() * qs.length)];
            return { tag: 'IEEE754＆対策', text: p.t, ...shuffleOpts(p.o, p.a) };
        }
        const pairs = [
            { orig: '1.6875', rounded: '1.5', ans: '0.1875', d: ['0.0625', '0.1250', '0.2500'] },
            { orig: '1.6875', rounded: '1.75', ans: '0.0625', d: ['0.1250', '0.1875', '0.2500'] },
            { orig: '1.375', rounded: '1.5', ans: '0.125', d: ['0.0625', '0.250', '0.375'] }
        ];
        const p = pairs[Math.floor(Math.random() * pairs.length)];
        return { tag: '丸め誤差暗算', text: `${p.orig} を丸めて ${p.rounded} にしたときの丸め誤差の絶対値は？`, ...shuffleOpts([p.ans, ...p.d], 0) };
    },

    // ⑩ 先生用『教室プロジェクター投影ライブバトル』
    projectorQuestions: [
        {
            badge: '⚖️ 第1問 // 2進有限小数トラップ',
            q: '次の10進数のうち、コンピュータ内部の2進数に変換したとき「丸め誤差ゼロ（有限小数）」で表せるのはどれ？',
            choices: ['A. 0.1', 'B. 0.2', 'C. 0.3', 'D. 0.625 (= 0.5 + 0.125)'],
            ans: 3,
            exp: '<strong>0.625 = 1/2 + 1/8 = 0.101(2)</strong>！2のマイナス乗の和で表せる数だけ有限小数になります！'
        },
        {
            badge: '⚖️ 第2問 // 桁落ち vs 情報落ち（超頻出！）',
            q: '「12.34 − 12.33 = 0.01」のように近い大きさの数どうしの引き算で有効数字が4桁→1桁に減る現象を何という？',
            choices: ['A. 丸め誤差', 'B. 桁落ち', 'C. 情報落ち', 'D. アンダーフロー'],
            ans: 1,
            exp: '近い数の引き算で上位桁が消えて有効数字が減るのが<strong>桁落ち</strong>！大小差の足し算で小さい数が消えるのが情報落ち！'
        },
        {
            badge: '⚖️ 第3問 // 情報落ちの回避ワザ',
            q: '「10000」に「0.005」を2,000回足し合わせたいとき、情報落ちを防ぐ最も正しい計算手順は？',
            choices: ['A. 10000から始めて0.005を1回ずつ足す', 'B. 0.005どうしを先に足し合わせてから10000に足す', 'C. 最初に10000を引いておく', 'D. すべての数を切り捨てて整数にする'],
            ans: 1,
            exp: '<strong>小さい数どうしを先に足し合わせて大きくしてから</strong>大きい数に足すのが鉄板テクニック！'
        },
        {
            badge: '⚖️ 第4問 // 2025第1回共テ模試 2の補数オーバーフロー',
            q: '4ビットの2の補数表現（表せる範囲：-8〜+7）で「3 + 6」を計算したとき、結果が「-7」に化けてしまう現象は？',
            choices: ['A. オーバーフロー（桁あふれ）', 'B. アンダーフロー', 'C. 打ち切り誤差', 'D. 桁落ち誤差'],
            ans: 0,
            exp: '最大値(+7)を超えて最上位ビット(符号)が1になってしまう現象＝<strong>オーバーフロー</strong>！'
        },
        {
            badge: '⚖️ 第5問 // 2025第3回共テ模試 IEEE 754 浮動小数点',
            q: '32ビット浮動小数点数（符号1・指数8・仮数23）で S=0, E=128, M=0.5 のとき、(-1)^S × 1.M × 2^(E-127) の値は？',
            choices: ['A. 1.5', 'B. 2.0', 'C. 3.0', 'D. 6.0'],
            ans: 2,
            exp: '(-1)^0 × 1.5 × 2^(128-127) ＝ 1 × 1.5 × 2 ＝ <strong>3.0</strong>！'
        }
    ]
});
window.calcSuite = calcSuite;

// ==================== 6. グローバルボタン結線 ====================
function bindClick(id, fn) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', fn);
}

bindClick('btn-to-title', () => { sound.playClick(); switchScreen('title'); });
bindClick('btn-start-trial', () => { sound.playGavel(); triggerFlash(); switchScreen('trial'); });
bindClick('btn-open-mock', () => calcSuite.openMock());
bindClick('btn-title-mock', () => calcSuite.openMock());
bindClick('btn-clear-mock', () => calcSuite.openMock());
bindClick('btn-open-hub', () => calcSuite.openHub());
bindClick('btn-title-redpen', () => calcSuite.openRedPen());
bindClick('btn-clear-redpen', () => calcSuite.openRedPen());
bindClick('btn-title-speed', () => calcSuite.openSpeed());
bindClick('btn-clear-speed', () => calcSuite.openSpeed());
bindClick('btn-title-wardrobe', () => calcSuite.openWardrobe());
bindClick('btn-open-memo', () => calcSuite.toggleScratchpad());
bindClick('btn-open-proj', () => calcSuite.openProjector());
bindClick('btn-open-guide', openGuideModal);
bindClick('btn-clear-back', () => { sound.playClick(); switchScreen('trial'); });
bindClick('btn-toggle-bgm', () => sound.toggleBgm(document.getElementById('btn-toggle-bgm')));
bindClick('btn-toggle-se', () => sound.toggleSe(document.getElementById('btn-toggle-se')));

// 初期化
calcSuite.syncVisuals();
updateHud();
renderCurrentStage();
