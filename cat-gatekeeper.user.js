// ==UserScript==
// @name         Cat Gatekeeper
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  Reminder to take a break and play a cat video.
// @author       groundcat, inspired by ZOKUZOKU
// @match        *://*/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addStyle
// ==/UserScript==

(function () {
    'use strict';
    console.log('[Cat Gatekeeper] Script initializing...');

    const REPO_BASE = 'https://cdn.jsdelivr.net/gh/groundcat/cat-gatekeeper-userscript';
    const CAT_VIDEO_URL = `${REPO_BASE}/assets/neko1.webm`;
    const CAT_SLEEP_URL = `${REPO_BASE}/assets/neko2.webm`;
    const CAT_EARS_URL = `${REPO_BASE}/assets/catears.png`;

    const DEFAULT_LIMIT_MINUTES = 60;
    const DEFAULT_BREAK_MINUTES = 5;

    const preloadVideo = document.createElement('video');
    preloadVideo.src = CAT_VIDEO_URL;
    preloadVideo.preload = 'auto';
    preloadVideo.muted = true;

    const preloadSleep = document.createElement('video');
    preloadSleep.src = CAT_SLEEP_URL;
    preloadSleep.preload = 'auto';
    preloadSleep.muted = true;

    const preventScroll = (e) => e.preventDefault();

    let catIsActive = false;
    let stopCountdown = () => { };

    function getSettings() {
        const disabledDomains = GM_getValue('cat_disabled_domains', []);
        const hostname = location.hostname;
        return {
            enabled: GM_getValue('cat_enabled', true),
            domainEnabled: !disabledDomains.includes(hostname),
            usageLimit: GM_getValue('cat_usage_limit', DEFAULT_LIMIT_MINUTES),
            breakTime: GM_getValue('cat_break_time', DEFAULT_BREAK_MINUTES),
        };
    }

    function saveSettings(settings) {
        GM_setValue('cat_enabled', settings.enabled);
        GM_setValue('cat_usage_limit', settings.usageLimit);
        GM_setValue('cat_break_time', settings.breakTime);

        let disabledDomains = GM_getValue('cat_disabled_domains', []);
        const hostname = location.hostname;
        if (settings.domainEnabled) {
            disabledDomains = disabledDomains.filter(d => d !== hostname);
        } else {
            if (!disabledDomains.includes(hostname)) {
                disabledDomains.push(hostname);
            }
        }
        GM_setValue('cat_disabled_domains', disabledDomains);
    }

    const KEY_ACTIVE_TIME_MS = 'cat_active_time_ms';
    const KEY_LAST_TICK_MS = 'cat_last_tick_ms';
    const KEY_IS_BREAK = 'cat_is_break';
    const KEY_BREAK_END_TIME = 'cat_break_end_time';

    if (typeof GM_getValue(KEY_ACTIVE_TIME_MS) !== 'number') {
        GM_setValue(KEY_ACTIVE_TIME_MS, 0);
    }

    let localLastTick = Date.now();

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
            localLastTick = Date.now();
            GM_setValue(KEY_LAST_TICK_MS, localLastTick);
        }
    });

    setInterval(() => {
        const settings = getSettings();

        if (GM_getValue(KEY_IS_BREAK, false)) {
            if (!catIsActive) {
                triggerBreak(settings.breakTime, settings.usageLimit);
            }
            return;
        } else {
            if (catIsActive) {
                dismissCat();
            }
        }

        if (!settings.enabled || !settings.domainEnabled) return;
        if (document.hidden || !document.hasFocus()) return;

        const now = Date.now();
        const globalLastTick = GM_getValue(KEY_LAST_TICK_MS, now);

        let totalActive = GM_getValue(KEY_ACTIVE_TIME_MS, 0);
        const delta = now - localLastTick;

        if (delta > 0 && delta < 5000) {
            totalActive += delta;
            GM_setValue(KEY_ACTIVE_TIME_MS, totalActive);
        }

        localLastTick = now;
        GM_setValue(KEY_LAST_TICK_MS, now);

        if (totalActive >= settings.usageLimit * 60 * 1000) {
            GM_setValue(KEY_IS_BREAK, true);
            GM_setValue(KEY_BREAK_END_TIME, now + settings.breakTime * 60 * 1000);
            triggerBreak(settings.breakTime, settings.usageLimit);
        }

    }, 1000);

    function triggerBreak(breakMinutes, usageLimit) {
        if (catIsActive) return;
        catIsActive = true;
        showCat(breakMinutes, usageLimit, () => {
            GM_setValue(KEY_ACTIVE_TIME_MS, 0);
            GM_setValue(KEY_IS_BREAK, false);
        });
    }

    function dismissCat() {
        const overlay = document.getElementById('cat-gatekeeper-overlay');
        if (!overlay) return;
        catIsActive = false;
        stopCountdown();

        overlay.querySelectorAll('video').forEach(v => {
            v.pause();
            v.removeAttribute('src');
            v.load();
        });

        overlay.style.transition = 'opacity 0.5s';
        overlay.style.opacity = '0';
        setTimeout(() => {
            overlay.remove();
            document.documentElement.style.overflow = '';
            document.removeEventListener('wheel', preventScroll);
            document.removeEventListener('touchmove', preventScroll);
        }, 500);
    }

    function showCat(breakMinutes, usageLimit, onBreakEnd) {
        const overlay = document.createElement('div');
        overlay.id = 'cat-gatekeeper-overlay';

        const countdown = document.createElement('div');
        countdown.id = 'cat-gatekeeper-countdown';

        let countdownCancelled = false;
        stopCountdown = () => { countdownCancelled = true; };

        function updateCountdown() {
            if (countdownCancelled) return;
            const breakEndTime = GM_getValue(KEY_BREAK_END_TIME, Date.now() + breakMinutes * 60 * 1000);
            const remainingMs = breakEndTime - Date.now();
            let seconds = Math.ceil(remainingMs / 1000);

            if (seconds <= 0) {
                dismissCat();
                onBreakEnd();
                return;
            }

            const m = Math.floor(seconds / 60);
            const s = seconds % 60;
            countdown.textContent = `${m}:${String(s).padStart(2, '0')}`;
            setTimeout(updateCountdown, 1000);
        }
        updateCountdown();

        const video = document.createElement('video');
        video.src = CAT_VIDEO_URL;
        video.autoplay = true;
        video.muted = true;
        video.playsInline = true;

        const videoSleep = document.createElement('video');
        videoSleep.src = CAT_SLEEP_URL;
        videoSleep.muted = true;
        videoSleep.playsInline = true;
        videoSleep.loop = true;
        videoSleep.style.display = 'none';

        const closeBtn = document.createElement('div');
        closeBtn.id = 'cat-gatekeeper-close-overlay';
        closeBtn.innerHTML = '&times;';
        closeBtn.style.cssText = `
            position: absolute;
            top: 20px;
            right: 30px;
            font-size: 40px;
            color: rgba(255, 255, 255, 0.6);
            cursor: pointer;
            z-index: 10;
            user-select: none;
            transition: color 0.2s;
        `;
        closeBtn.addEventListener('mouseover', () => closeBtn.style.color = 'white');
        closeBtn.addEventListener('mouseout', () => closeBtn.style.color = 'rgba(255, 255, 255, 0.6)');
        closeBtn.addEventListener('click', () => {
            dismissCat();
            onBreakEnd();
        });

        overlay.appendChild(countdown);
        overlay.appendChild(video);
        overlay.appendChild(videoSleep);
        overlay.appendChild(closeBtn);
        document.body.appendChild(overlay);
        document.documentElement.style.overflow = 'hidden';
        document.addEventListener('wheel', preventScroll, { passive: false });
        document.addEventListener('touchmove', preventScroll, { passive: false });

        document.querySelectorAll('video').forEach(v => {
            if (v !== video && v !== videoSleep) v.pause();
        });

        video.addEventListener('ended', () => {
            video.style.display = 'none';
            videoSleep.style.display = 'block';
            videoSleep.classList.add('sleeping');
            videoSleep.play();
        });
    }

    GM_addStyle(`
        #cat-gatekeeper-ears {
            position: fixed;
            bottom: 0;
            right: 20px;
            width: 80px;
            height: 32px;
            z-index: 2147483647;
            pointer-events: none;
            transition: transform 0.2s, opacity 0.2s;
            opacity: 0.8;
            border-top-left-radius: 8px;
            border-top-right-radius: 8px;
        }
        #cat-gatekeeper-ears.hovered {
            transform: translateY(-2px);
            opacity: 1;
        }
        #cat-gatekeeper-ears.dragging {
            transition: none;
            opacity: 1;
            cursor: grabbing !important;
        }
        #cat-gatekeeper-ears img {
            width: 100%;
            height: 100%;
            display: block;
        }
        #cat-gatekeeper-settings {
            position: fixed;
            bottom: 40px;
            right: 20px;
            background: rgba(255, 255, 255, 0.95);
            border: 1px solid #ccc;
            border-radius: 8px;
            padding: 15px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            z-index: 2147483647;
            font-family: sans-serif;
            font-size: 14px;
            color: #333;
            display: none;
            flex-direction: column;
            gap: 10px;
            backdrop-filter: blur(5px);
        }
        #cat-gatekeeper-settings label {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 10px;
        }
        #cat-gatekeeper-settings input[type="number"] {
            width: 60px;
            padding: 4px;
            border: 1px solid #ccc;
            border-radius: 4px;
        }
        #cat-gatekeeper-settings .btn-row {
            display: flex;
            justify-content: flex-end;
            gap: 8px;
            margin-top: 5px;
        }
        #cat-gatekeeper-settings button {
            padding: 5px 10px;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            background: #eee;
            color: #333;
        }
        #cat-gatekeeper-settings button.primary {
            background: #4caf50;
            color: white;
        }
        #cat-gatekeeper-settings button:hover {
            opacity: 0.9;
        }

        #cat-gatekeeper-overlay {
            position: fixed;
            top: 0;
            left: 0;
            width: 100vw;
            height: 100vh;
            background: rgba(0, 0, 0, 0.85);
            z-index: 9999999;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            color: white;
            font-family: sans-serif;
        }
        #cat-gatekeeper-countdown {
            font-size: 48px;
            font-weight: bold;
            margin-bottom: 20px;
            text-shadow: 0 2px 4px rgba(0,0,0,0.5);
        }
        #cat-gatekeeper-overlay video {
            max-width: 90vw;
            max-height: 70vh;
        }
    `);

    function initUI() {
        if (!document.body) {
            console.warn('[Cat Gatekeeper] document.body not found, retrying UI init...');
            setTimeout(initUI, 100);
            return;
        }

        console.log('[Cat Gatekeeper] Initializing UI elements...');

        const earsContainer = document.createElement('div');
        earsContainer.id = 'cat-gatekeeper-ears';
        earsContainer.title = 'Cat Gatekeeper Settings';

        const savedRight = GM_getValue('cat_ear_right', 20);
        earsContainer.style.right = savedRight + 'px';

        const earsImg = new Image();
        earsImg.crossOrigin = 'Anonymous';
        earsImg.src = CAT_EARS_URL;
        earsContainer.appendChild(earsImg);

        document.body.appendChild(earsContainer);

        const hitCanvas = document.createElement('canvas');
        const hitCtx = hitCanvas.getContext('2d', { willReadFrequently: true });

        earsImg.onload = () => {
            hitCanvas.width = earsImg.naturalWidth;
            hitCanvas.height = earsImg.naturalHeight;
            hitCtx.drawImage(earsImg, 0, 0);
        };

        const settingsPanel = document.createElement('div');
        settingsPanel.id = 'cat-gatekeeper-settings';

        settingsPanel.innerHTML = `
            <div style="font-weight: bold; margin-bottom: 5px; border-bottom: 1px solid #ddd; padding-bottom: 5px;">Cat Gatekeeper</div>
            <label>
                <span>Global Enabled</span>
                <input type="checkbox" id="cat-gatekeeper-toggle" />
            </label>
            <label>
                <span style="font-size: 0.9em;">Enable on this site</span>
                <input type="checkbox" id="cat-gatekeeper-domain-toggle" />
            </label>
            <label>
                <span>Limit (mins)</span>
                <input type="number" id="cat-gatekeeper-limit" min="1" step="0.1" />
            </label>
            <label>
                <span>Break (mins)</span>
                <input type="number" id="cat-gatekeeper-break" min="1" step="0.1" />
            </label>
            <div class="btn-row">
                <button id="cat-gatekeeper-close">Close</button>
                <button id="cat-gatekeeper-save" class="primary">Save</button>
            </div>
        `;
        document.body.appendChild(settingsPanel);

        let panelOpen = false;

        function toggleSettings() {
            console.log('[Cat Gatekeeper] Ears clicked, toggling settings...');
            panelOpen = !panelOpen;
            settingsPanel.style.display = panelOpen ? 'flex' : 'none';
            if (panelOpen) {
                const currentSettings = getSettings();
                document.getElementById('cat-gatekeeper-toggle').checked = currentSettings.enabled;
                document.getElementById('cat-gatekeeper-domain-toggle').checked = currentSettings.domainEnabled;
                document.getElementById('cat-gatekeeper-limit').value = currentSettings.usageLimit;
                document.getElementById('cat-gatekeeper-break').value = currentSettings.breakTime;
            }
        }

        function isOverNonTransparentPixel(e) {
            const rect = earsContainer.getBoundingClientRect();
            if (e.clientX >= rect.left && e.clientX <= rect.right &&
                e.clientY >= rect.top && e.clientY <= rect.bottom) {

                if (hitCanvas.width > 0 && hitCanvas.height > 0) {
                    const scaleX = hitCanvas.width / rect.width;
                    const scaleY = hitCanvas.height / rect.height;
                    const x = (e.clientX - rect.left) * scaleX;
                    const y = (e.clientY - rect.top) * scaleY;

                    const pixel = hitCtx.getImageData(x, y, 1, 1).data;
                    return pixel[3] > 10;
                }
            }
            return false;
        }

        let isDragging = false;
        let dragStartX = 0;
        let dragStartRight = 20;
        let didDrag = false;

        document.addEventListener('mousedown', (e) => {
            if (e.button === 0 && isOverNonTransparentPixel(e)) {
                isDragging = true;
                didDrag = false;
                dragStartX = e.clientX;
                dragStartRight = parseFloat(getComputedStyle(earsContainer).right) || 20;

                e.preventDefault();
                e.stopPropagation();
            }
        }, true);

        document.addEventListener('mousemove', (e) => {
            if (isDragging) {
                earsContainer.classList.add('dragging');
                const deltaX = e.clientX - dragStartX;
                if (Math.abs(deltaX) > 3) {
                    didDrag = true;
                }

                let newRight = dragStartRight - deltaX;
                const maxRight = window.innerWidth - earsContainer.offsetWidth;
                if (newRight < 0) newRight = 0;
                if (newRight > maxRight) newRight = maxRight;

                earsContainer.style.right = newRight + 'px';

                e.preventDefault();
                e.stopPropagation();
            } else {
                if (isOverNonTransparentPixel(e)) {
                    earsContainer.classList.add('hovered');
                    earsContainer.style.cursor = 'grab';
                } else {
                    earsContainer.classList.remove('hovered');
                    earsContainer.style.cursor = '';
                }
            }
        }, true);

        document.addEventListener('mouseup', (e) => {
            if (isDragging) {
                isDragging = false;
                earsContainer.classList.remove('dragging');

                if (didDrag) {
                    const currentRight = parseFloat(earsContainer.style.right) || 20;
                    GM_setValue('cat_ear_right', currentRight);
                } else {
                    toggleSettings();
                }

                e.preventDefault();
                e.stopPropagation();
                setTimeout(() => { didDrag = false; }, 0);
            }
        }, true);

        document.addEventListener('click', (e) => {
            if (isOverNonTransparentPixel(e) || didDrag) {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();
            }
        }, true);

        document.getElementById('cat-gatekeeper-close').addEventListener('click', () => {
            panelOpen = false;
            settingsPanel.style.display = 'none';
        });

        document.getElementById('cat-gatekeeper-save').addEventListener('click', () => {
            const enabled = document.getElementById('cat-gatekeeper-toggle').checked;
            const domainEnabled = document.getElementById('cat-gatekeeper-domain-toggle').checked;
            const usageLimit = parseFloat(document.getElementById('cat-gatekeeper-limit').value) || DEFAULT_LIMIT_MINUTES;
            const breakTime = parseFloat(document.getElementById('cat-gatekeeper-break').value) || DEFAULT_BREAK_MINUTES;

            console.log('[Cat Gatekeeper] Saving settings:', { enabled, domainEnabled, usageLimit, breakTime });
            saveSettings({ enabled, domainEnabled, usageLimit, breakTime });
            panelOpen = false;
            settingsPanel.style.display = 'none';

            if (enabled && domainEnabled) {
                GM_setValue(KEY_ACTIVE_TIME_MS, 0);
            } else {
                if (catIsActive) dismissCat();
                if (!enabled) GM_setValue(KEY_IS_BREAK, false);
            }
        });
    }

    initUI();

})();
