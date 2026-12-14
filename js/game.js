/* 云层穿越 · 飞机跑酷小游戏（纯 Canvas，无外部依赖） */
(function () {
    'use strict';

    var W = 960, H = 540;
    var cv = document.getElementById('gameCanvas');
    if (!cv) return;
    var ctx = cv.getContext('2d');
    var scoreEl = document.getElementById('gameScore');
    var bestEl = document.getElementById('gameBest');
    var speedEl = document.getElementById('gameSpeed');
    var overlay = document.getElementById('gameOverlay');
    var overlayTitle = document.getElementById('overlayTitle');
    var overlayText = document.getElementById('overlayText');
    var overlayBtn = document.getElementById('overlayBtn');
    var muteBtn = document.getElementById('gameMute');

    var BEST_KEY = 'aviation_cloud_best';
    var MUTE_KEY = 'aviation_cloud_mute';
    var best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0;
    var muted = localStorage.getItem(MUTE_KEY) === '1';
    if (bestEl) bestEl.textContent = best;

    // ---------------- 基础状态 ----------------
    var state = 'ready';          // ready | playing | over
    var score = 0;
    var speedBase = 230;
    var targetY = H / 2;
    var player = { x: 170, y: H / 2, w: 78, h: 34 };
    var obstacles = [];
    var stars = [];
    var particles = [];
    var bgClouds = [];
    var timeAlive = 0;
    var spawnTimer = 0;
    var lastTs = 0;
    var shake = 0;
    var flash = 0;

    function rand(a, b) { return a + Math.random() * (b - a); }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

    // ---------------- 音效（WebAudio，无外部文件） ----------------
    var actx = null;
    function ensureAudio() {
        if (!actx) {
            var AC = window.AudioContext || window.webkitAudioContext;
            if (AC) actx = new AC();
        }
        if (actx && actx.state === 'suspended') actx.resume();
    }
    function beep(freq, dur, type, vol) {
        if (muted || !actx) return;
        try {
            var o = actx.createOscillator();
            var g = actx.createGain();
            o.type = type || 'sine';
            o.frequency.setValueAtTime(freq, actx.currentTime);
            g.gain.setValueAtTime(vol || 0.05, actx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
            o.connect(g); g.connect(actx.destination);
            o.start(); o.stop(actx.currentTime + dur);
        } catch (e) { /* ignore */ }
    }
    function crashSound() {
        if (muted || !actx) return;
        try {
            var o = actx.createOscillator();
            var g = actx.createGain();
            o.type = 'sawtooth';
            o.frequency.setValueAtTime(180, actx.currentTime);
            o.frequency.exponentialRampToValueAtTime(40, actx.currentTime + 0.5);
            g.gain.setValueAtTime(0.09, actx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + 0.55);
            o.connect(g); g.connect(actx.destination);
            o.start(); o.stop(actx.currentTime + 0.55);
        } catch (e) { /* ignore */ }
    }

    // ---------------- 画布尺寸 ----------------
    function setupCanvas() {
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        cv.width = W * dpr;
        cv.height = H * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
    }
    setupCanvas();

    // ---------------- 背景云与航线 ----------------
    function initBg() {
        bgClouds = [];
        for (var i = 0; i < 14; i++) {
            bgClouds.push({
                x: rand(-100, W + 100),
                y: rand(40, H - 40),
                s: rand(0.5, 1.6),
                a: rand(0.05, 0.16),
                v: rand(12, 38)
            });
        }
    }
    initBg();

    function drawSky() {
        var g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#0a2340');
        g.addColorStop(0.42, '#124a7a');
        g.addColorStop(0.78, '#3a8dcc');
        g.addColorStop(1, '#7fc0e8');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);

        // 航线：缓慢移动的虚线弧与航点
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,.12)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([10, 16]);
        var off = (timeAlive * 26) % 200;
        for (var i = 0; i < 3; i++) {
            ctx.beginPath();
            var y = 90 + i * 170 + Math.sin(timeAlive * 0.25 + i) * 12;
            ctx.moveTo(-200 + off, y);
            ctx.quadraticCurveTo(W * 0.5, y - 90, W + 200 + off, y + 40);
            ctx.stroke();
        }
        ctx.setLineDash([]);
        for (var k = 0; k < 6; k++) {
            var wx = (k * 190 + timeAlive * 18) % (W + 120) - 60;
            var wy = 120 + (k % 3) * 150;
            ctx.beginPath();
            ctx.arc(wx, wy, 2.4, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(240,197,116,.35)';
            ctx.fill();
            ctx.beginPath();
            ctx.arc(wx, wy, 7, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(240,197,116,.18)';
            ctx.stroke();
        }
        ctx.restore();

        // 远景云层
        ctx.save();
        for (var c = 0; c < bgClouds.length; c++) {
            var cl = bgClouds[c];
            drawCloud(cl.x, cl.y, 150 * cl.s, 46 * cl.s, cl.a, c * 1.7);
        }
        ctx.restore();
    }

    function drawCloud(x, y, w, h, alpha, seed) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        var n = 5;
        for (var i = 0; i < n; i++) {
            var px = x + (i / (n - 1)) * w;
            var py = y + Math.sin(seed + i * 1.1) * h * 0.16;
            var r = h * (0.62 + 0.3 * Math.abs(Math.sin(seed * 2 + i)));
            ctx.moveTo(px + r, py);
            ctx.arc(px, py, r, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.restore();
    }

    // ---------------- 障碍云（带缺口） ----------------
    function drawCloudBand(x, y, w, h, top) {
        ctx.save();
        var grad = ctx.createLinearGradient(x, top ? y + h : y, x, top ? y : y + h);
        grad.addColorStop(0, 'rgba(255,255,255,.97)');
        grad.addColorStop(0.65, 'rgba(226,236,246,.96)');
        grad.addColorStop(1, 'rgba(176,198,219,.95)');
        ctx.fillStyle = grad;
        var n = Math.max(3, Math.round(w / 34));
        for (var i = 0; i <= n; i++) {
            var px = x + (i / n) * w;
            var py = top ? y + h - 6 : y + 6;
            var r = 20 + 14 * Math.abs(Math.sin(i * 1.7 + x * 0.01));
            ctx.beginPath();
            ctx.arc(px, py, r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.fillRect(x, y, w, h);
        ctx.restore();
    }

    function spawnObstacle() {
        var gapH = Math.max(150, 240 - score * 0.16);
        var margin = 96;
        var gapY = rand(margin + gapH / 2, H - margin - gapH / 2);
        var w = rand(92, 138);
        obstacles.push({ x: W + 40, w: w, gapY: gapY, gapH: gapH, passed: false });
        if (Math.random() < 0.68) {
            stars.push({ x: W + 40 + w / 2, y: gapY + rand(-gapH * 0.22, gapH * 0.22), r: 13, got: false, ph: rand(0, 6.28) });
        }
    }

    // ---------------- 飞机 ----------------
    function drawJet(x, y, tilt) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(clamp(tilt, -0.28, 0.28));
        var s = 1;
        // 尾焰
        var flame = 12 + Math.sin(timeAlive * 22) * 4;
        var fg = ctx.createLinearGradient(-44, 0, -70 - flame, 0);
        fg.addColorStop(0, 'rgba(255,214,120,.95)');
        fg.addColorStop(1, 'rgba(255,140,60,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(-36, -6);
        ctx.lineTo(-62 - flame, 0);
        ctx.lineTo(-36, 6);
        ctx.closePath();
        ctx.fill();

        // 机身
        ctx.fillStyle = '#dfe8f1';
        ctx.beginPath();
        ctx.moveTo(40, 0);
        ctx.lineTo(12, -8);
        ctx.lineTo(-24, -7);
        ctx.lineTo(-34, -2);
        ctx.lineTo(-34, 2);
        ctx.lineTo(-24, 7);
        ctx.lineTo(12, 8);
        ctx.closePath();
        ctx.fill();

        // 主翼
        ctx.fillStyle = '#b9c9d9';
        ctx.beginPath();
        ctx.moveTo(2, -1);
        ctx.lineTo(-26, -27);
        ctx.lineTo(-10, -27);
        ctx.lineTo(16, -3);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(2, 1);
        ctx.lineTo(-26, 27);
        ctx.lineTo(-10, 27);
        ctx.lineTo(16, 3);
        ctx.closePath();
        ctx.fill();

        // 垂尾
        ctx.fillStyle = '#9fb3c7';
        ctx.beginPath();
        ctx.moveTo(-22, -4);
        ctx.lineTo(-32, -17);
        ctx.lineTo(-22, -17);
        ctx.lineTo(-14, -4);
        ctx.closePath();
        ctx.fill();

        // 座舱与机徽
        ctx.fillStyle = '#2b4a66';
        ctx.beginPath();
        ctx.ellipse(22, -2, 7, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d9a441';
        ctx.beginPath();
        ctx.arc(4, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    // ---------------- 星空道具 ----------------
    function drawStar(s) {
        ctx.save();
        ctx.translate(s.x, s.y + Math.sin(timeAlive * 3 + s.ph) * 5);
        ctx.rotate(Math.sin(timeAlive * 2 + s.ph) * 0.18);
        ctx.shadowColor = 'rgba(240,197,116,.85)';
        ctx.shadowBlur = 16;
        ctx.fillStyle = '#f3c96b';
        ctx.beginPath();
        for (var i = 0; i < 10; i++) {
            var r = i % 2 === 0 ? s.r : s.r * 0.45;
            var a = -Math.PI / 2 + i * Math.PI / 5;
            var px = Math.cos(a) * r, py = Math.sin(a) * r;
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    function burst(x, y, color, n) {
        for (var i = 0; i < n; i++) {
            var a = rand(0, Math.PI * 2), sp = rand(40, 240);
            particles.push({
                x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
                life: rand(0.4, 1.0), age: 0, r: rand(1.5, 3.6), color: color
            });
        }
    }

    // ---------------- 游戏流程 ----------------
    function reset() {
        state = 'ready';
        score = 0;
        timeAlive = 0;
        spawnTimer = 0.4;
        obstacles = [];
        stars = [];
        particles = [];
        player.y = H / 2;
        targetY = H / 2;
        shake = 0;
        flash = 0;
        updateHud();
        showOverlay('ready');
    }

    function start() {
        ensureAudio();
        reset();
        state = 'playing';
        hideOverlay();
        beep(520, 0.12, 'triangle', 0.05);
        setTimeout(function () { beep(760, 0.14, 'triangle', 0.05); }, 120);
    }

    function gameOver() {
        state = 'over';
        crashSound();
        shake = 16;
        flash = 0.6;
        burst(player.x, player.y, '#ffd27a', 26);
        burst(player.x, player.y, '#ff8c5a', 14);
        if (score > best) {
            best = Math.floor(score);
            localStorage.setItem(BEST_KEY, String(best));
            if (bestEl) bestEl.textContent = best;
        }
        showOverlay('over');
    }

    function showOverlay(kind) {
        if (!overlay) return;
        overlay.classList.remove('hidden');
        overlay.classList.toggle('is-over', kind === 'over');
        if (kind === 'ready') {
            overlayTitle.textContent = '云层穿越 · 准备起飞';
            overlayText.innerHTML = '鼠标或手指上下移动，控制歼-20穿过云层缺口；<br>收集金色星星每颗 +50 分。按空格键或点击按钮开始。';
            overlayBtn.textContent = '开始飞行';
        } else {
            overlayTitle.textContent = '本次得分 ' + Math.floor(score);
            overlayText.innerHTML = '最高纪录 <b>' + best + '</b> 分。<br>再来一次，飞得更远。';
            overlayBtn.textContent = '重新起飞';
        }
    }

    function hideOverlay() {
        if (overlay) overlay.classList.add('hidden');
    }

    function updateHud() {
        if (scoreEl) scoreEl.textContent = Math.floor(score);
        if (speedEl) speedEl.textContent = Math.round(230 + Math.min(score * 0.35, 290)) + ' km/h';
    }

    // ---------------- 更新 ----------------
    function update(dt) {
        timeAlive += dt;

        // 背景云
        for (var i = 0; i < bgClouds.length; i++) {
            var c = bgClouds[i];
            c.x -= c.v * dt;
            if (c.x < -220) { c.x = W + rand(60, 260); c.y = rand(40, H - 40); }
        }

        // 粒子
        for (var p = particles.length - 1; p >= 0; p--) {
            var pt = particles[p];
            pt.age += dt;
            if (pt.age >= pt.life) { particles.splice(p, 1); continue; }
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            pt.vx *= 0.98;
            pt.vy = pt.vy * 0.98 + 60 * dt;
        }
        if (shake > 0) shake = Math.max(0, shake - dt * 40);
        if (flash > 0) flash = Math.max(0, flash - dt * 2.2);

        if (state !== 'playing') {
            // 待机时飞机轻轻浮动
            if (state === 'ready') {
                player.y = H / 2 + Math.sin(timeAlive * 1.6) * 12;
            }
            return;
        }

        var speed = 230 + Math.min(score * 0.35, 290);
        var tilt = 0;

        // 玩家跟随
        var follow = state === 'playing' ? clamp(dt * 9, 0, 1) : 1;
        var dy = targetY - player.y;
        player.y += dy * follow;
        tilt = clamp(dy * 0.012, -0.28, 0.28);
        player.y = clamp(player.y, 30, H - 30);

        // 生成障碍
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
            spawnObstacle();
            var interval = Math.max(0.78, 1.42 - score * 0.0022);
            spawnTimer = interval * rand(0.85, 1.15);
        }

        // 障碍移动与回收
        for (var o = obstacles.length - 1; o >= 0; o--) {
            var ob = obstacles[o];
            ob.x -= speed * dt;
            if (!ob.passed && ob.x + ob.w < player.x - player.w / 2) {
                ob.passed = true;
                score += 8;
            }
            if (ob.x + ob.w < -60) obstacles.splice(o, 1);
        }

        // 星星
        for (var s = stars.length - 1; s >= 0; s--) {
            var st = stars[s];
            st.x -= speed * dt;
            if (!st.got) {
                var sy = st.y + Math.sin(timeAlive * 3 + st.ph) * 5;
                var dx = Math.abs(st.x - player.x);
                var dyy = Math.abs(sy - player.y);
                if (dx < player.w / 2 + st.r && dyy < player.h / 2 + st.r) {
                    st.got = true;
                    score += 50;
                    burst(st.x, sy, '#f3c96b', 14);
                    beep(880, 0.1, 'triangle', 0.05);
                }
            }
            if (st.x < -40 || st.got) stars.splice(s, 1);
        }

        // 距离得分
        score += dt * 6;

        // 碰撞检测（矩形近似，留一点余量）
        var px = player.x, py = player.y;
        var pw = player.w * 0.72, ph = player.h * 0.62;
        for (var k = 0; k < obstacles.length; k++) {
            var ob2 = obstacles[k];
            var topH = ob2.gapY - ob2.gapH / 2;
            var botY = ob2.gapY + ob2.gapH / 2;
            var overlapX = Math.abs((ob2.x + ob2.w / 2) - px) < (ob2.w / 2 + pw / 2);
            if (!overlapX) continue;
            var hitTop = py - ph / 2 < topH;
            var hitBot = py + ph / 2 > botY;
            if (hitTop || hitBot) {
                gameOver();
                return;
            }
        }

        updateHud();
        lastTilt = tilt;
    }

    var lastTilt = 0;

    // ---------------- 渲染 ----------------
    function render() {
        ctx.save();
        if (shake > 0) {
            ctx.translate(rand(-shake, shake) * 0.5, rand(-shake, shake) * 0.5);
        }
        drawSky();

        // 障碍云
        for (var i = 0; i < obstacles.length; i++) {
            var ob = obstacles[i];
            var topH = ob.gapY - ob.gapH / 2;
            var botY = ob.gapY + ob.gapH / 2;
            // 缺口提示光带
            var g = ctx.createLinearGradient(ob.x, ob.gapY - ob.gapH / 2, ob.x, ob.gapY + ob.gapH / 2);
            g.addColorStop(0, 'rgba(255,255,255,.10)');
            g.addColorStop(0.5, 'rgba(240,197,116,.10)');
            g.addColorStop(1, 'rgba(255,255,255,.10)');
            ctx.fillStyle = g;
            ctx.fillRect(ob.x, topH, ob.w, ob.gapH);
            drawCloudBand(ob.x, 0, ob.w, topH, true);
            drawCloudBand(ob.x, botY, ob.w, H - botY, false);
        }

        // 星星
        for (var s = 0; s < stars.length; s++) drawStar(stars[s]);

        // 粒子
        for (var p = 0; p < particles.length; p++) {
            var pt = particles[p];
            ctx.globalAlpha = 1 - pt.age / pt.life;
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // 飞机
        drawJet(player.x, player.y, lastTilt);

        // 闪光
        if (flash > 0) {
            ctx.fillStyle = 'rgba(255,255,255,' + flash * 0.5 + ')';
            ctx.fillRect(0, 0, W, H);
        }

        // 速度线
        if (state === 'playing') {
            ctx.strokeStyle = 'rgba(255,255,255,.10)';
            ctx.lineWidth = 1;
            for (var l = 0; l < 5; l++) {
                var ly = (l * 113 + (timeAlive * 340) % 113) % H;
                ctx.beginPath();
                ctx.moveTo((l * 197 + timeAlive * 60) % W, ly);
                ctx.lineTo((l * 197 + timeAlive * 60) % W + 46, ly);
                ctx.stroke();
            }
        }
        ctx.restore();
    }

    // ---------------- 主循环 ----------------
    function loop(ts) {
        if (!lastTs) lastTs = ts;
        var dt = Math.min((ts - lastTs) / 1000, 0.05);
        lastTs = ts;
        update(dt);
        render();
        requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);

    // ---------------- 输入 ----------------
    function pointerToY(clientY) {
        var r = cv.getBoundingClientRect();
        return clamp(((clientY - r.top) / r.height) * H, 30, H - 30);
    }
    function onPointer(e) {
        if (e.touches && e.touches.length) {
            targetY = pointerToY(e.touches[0].clientY);
        } else {
            targetY = pointerToY(e.clientY);
        }
        if (e.cancelable) e.preventDefault();
    }
    cv.addEventListener('mousemove', onPointer);
    cv.addEventListener('touchstart', function (e) { ensureAudio(); onPointer(e); }, { passive: false });
    cv.addEventListener('touchmove', onPointer, { passive: false });

    window.addEventListener('keydown', function (e) {
        if (e.key === ' ' || e.key === 'Spacebar' || e.code === 'Space') {
            e.preventDefault();
            if (state === 'ready' || state === 'over') start();
            return;
        }
        if (state !== 'playing') return;
        var step = 42;
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { targetY = clamp(targetY - step, 30, H - 30); e.preventDefault(); }
        if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { targetY = clamp(targetY + step, 30, H - 30); e.preventDefault(); }
    });

    if (overlayBtn) {
        overlayBtn.addEventListener('click', start);
    }
    if (muteBtn) {
        muteBtn.textContent = muted ? '音效关' : '音效开';
        muteBtn.addEventListener('click', function () {
            muted = !muted;
            localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
            muteBtn.textContent = muted ? '音效关' : '音效开';
            ensureAudio();
        });
    }

    window.addEventListener('resize', function () { setupCanvas(); });

    // 调试接口（便于自动化检查）
    window.CloudGame = {
        start: start,
        reset: reset,
        getState: function () { return state; },
        getScore: function () { return Math.floor(score); },
        setY: function (y) { targetY = clamp(y, 30, H - 30); },
        forceCrash: function () { if (state === 'playing') gameOver(); }
    };

    updateHud();
    showOverlay('ready');
})();
