(() => {
  const CAT_AVATARS = [
    { id: 'mochi', name: 'Mochi', color: '#ffd6e0', ear: '#ff8fa3', face: '#fff5f7' },
    { id: 'ginger', name: 'Ginger', color: '#ffd199', ear: '#f48c06', face: '#fff3e0' },
    { id: 'shadow', name: 'Shadow', color: '#4a3f55', ear: '#2b2433', face: '#5e526b' },
    { id: 'luna', name: 'Luna', color: '#e2d4f0', ear: '#9d79bc', face: '#f7f2fc' },
    { id: 'boba', name: 'Boba', color: '#e5dcd3', ear: '#6b4f4b', face: '#fcf8f5' },
    { id: 'matcha', name: 'Matcha', color: '#c7f2d6', ear: '#52b788', face: '#eefcf3' }
  ];

  const DEFAULT_STICKERS = [
    { em: '😺', lbl: 'Happy', hint: 'peekaboo' },
    { em: '😹', lbl: 'LMAO', hint: 'zoomies' },
    { em: '😻', lbl: 'Love', hint: 'hearts' },
    { em: '😾', lbl: 'Bap!', hint: 'bap' },
    { em: '🧶', lbl: 'Yarn', hint: 'yarn' },
    { em: '🍞', lbl: 'Loaf', hint: 'loaf' },
    { em: '📦', lbl: 'If I fits', hint: 'box' },
    { em: '🐟', lbl: 'Snacks', hint: 'fish' },
    { em: '💤', lbl: 'Eepy', hint: 'sleep' },
    { em: '✨', lbl: 'Zoomies', hint: 'zoomies' }
  ];

  const QUICK_REACTIONS = ['🐾', '😻', '😹', '🐟', '🧶', '💤'];

  const CUTE_ROOM_NAMES = [
    'meow-lounge', 'cozy-beans', 'midnight-zoomies', 'purr-palace',
    'chonky-loaf', 'catnip-club', 'milk-bar', 'box-fort'
  ];

  function createCatSvg(catId, size = 36) {
    const cat = CAT_AVATARS.find((c) => c.id === catId) || CAT_AVATARS[0];
    const isDark = cat.id === 'shadow';
    const eyeColor = isDark ? '#ffd166' : '#3d2c2e';
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M12 28 L16 10 L29 20 Z" fill="${cat.ear}" />
        <path d="M52 28 L48 10 L35 20 Z" fill="${cat.ear}" />
        <circle cx="32" cy="36" r="21" fill="${cat.color}" />
        <ellipse cx="32" cy="40" rx="15" ry="12" fill="${cat.face}" />
        <circle cx="24" cy="34" r="3" fill="${eyeColor}" />
        <circle cx="40" cy="34" r="3" fill="${eyeColor}" />
        <circle cx="25" cy="33" r="1" fill="#fff" />
        <circle cx="41" cy="33" r="1" fill="#fff" />
        <ellipse cx="19" cy="39" rx="3.2" ry="1.8" fill="#ff9ebb" opacity="0.7" />
        <ellipse cx="45" cy="39" rx="3.2" ry="1.8" fill="#ff9ebb" opacity="0.7" />
        <path d="M30 39 L34 39 L32 41.5 Z" fill="#ff758f" />
        <path d="M27 43 Q30 46 32 43 Q34 46 37 43" stroke="${eyeColor}" stroke-width="2" stroke-linecap="round" fill="none" />
      </svg>
    `;
  }

  function renderAvatarHtml(pfp, catId, size = 34) {
    if (pfp) {
      return `<img src="${pfp}" alt="PFP" class="user-pfp-img" />`;
    }
    return createCatSvg(catId, size);
  }

  function resizeImageFile(file, maxSize = 140, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let { width, height } = img;
          if (width > height) {
            if (width > maxSize) {
              height = Math.round((height * maxSize) / width);
              width = maxSize;
            }
          } else if (height > maxSize) {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/webp', quality));
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // ==================== STATE ====================
  let socket = null;
  let selfId = null;
  let currentRoom = getInitialRoomFromUrl();
  let selectedCatId = localStorage.getItem('purr_cat') || 'mochi';
  let customPfp = localStorage.getItem('purr_pfp') || null;
  let soundEnabled = localStorage.getItem('purr_sound') !== 'off';
  let customStickers = loadJson('purr_custom_stickers', []);
  let customAnims = loadJson('purr_custom_anims', [
    { style: 'rain', emoji: '🐾', caption: 'Paw Rain!' },
    { style: 'spin', emoji: '😻', caption: 'Purr Spin!' }
  ]);
  let typingTimeout = null;
  let isTyping = false;
  let animCounter = 0;

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_e) {
      return fallback;
    }
  }

  // ==================== DOM ====================
  const joinModal = document.getElementById('join-modal');
  const joinForm = document.getElementById('join-form');
  const avatarPicker = document.getElementById('avatar-picker');
  const inputPfpFile = document.getElementById('input-pfp-file');
  const pfpPreviewWrap = document.getElementById('pfp-preview-wrap');
  const pfpPreviewImg = document.getElementById('pfp-preview-img');
  const btnClearPfp = document.getElementById('btn-clear-pfp');

  const inputName = document.getElementById('input-name');
  const inputIg = document.getElementById('input-ig');
  const inputRoom = document.getElementById('input-room');
  const btnRandomRoom = document.getElementById('btn-random-room');

  const sidebar = document.getElementById('sidebar');
  const sidebarBackdrop = document.getElementById('sidebar-backdrop');
  const btnOpenSidebar = document.getElementById('btn-open-sidebar');
  const btnCloseSidebar = document.getElementById('btn-close-sidebar');

  const inviteUrlDisplay = document.getElementById('invite-url-display');
  const btnCopyInvite = document.getElementById('btn-copy-invite');
  const btnShareInvite = document.getElementById('btn-share-invite');
  const btnHeaderInvite = document.getElementById('btn-header-invite');

  const usersList = document.getElementById('users-list');
  const onlineCountBadge = document.getElementById('online-count-badge');
  const headerRoomName = document.getElementById('header-room-name');
  const headerOnlineMini = document.getElementById('header-online-mini');

  const messagesContainer = document.getElementById('messages-container');
  const typingIndicator = document.getElementById('typing-indicator');
  const typingText = document.getElementById('typing-text');

  const chatForm = document.getElementById('chat-form');
  const messageInput = document.getElementById('message-input');
  const btnStickerToggle = document.getElementById('btn-sticker-toggle');
  const stickerTray = document.getElementById('sticker-tray');
  const stickerGrid = document.getElementById('sticker-grid');
  const btnCloseTray = document.getElementById('btn-close-tray');

  const trayTabs = document.querySelectorAll('.tray-tab');
  const customStickerEmoji = document.getElementById('custom-sticker-emoji');
  const customStickerLabel = document.getElementById('custom-sticker-label');
  const btnSaveEmojiSticker = document.getElementById('btn-save-emoji-sticker');
  const inputCustomStickerFile = document.getElementById('input-custom-sticker-file');

  const customAnimStyle = document.getElementById('custom-anim-style');
  const customAnimEmoji = document.getElementById('custom-anim-emoji');
  const customAnimCaption = document.getElementById('custom-anim-caption');
  const btnSendCustomAnim = document.getElementById('btn-send-custom-anim');
  const savedAnimsList = document.getElementById('saved-anims-list');

  const btnEditProfile = document.getElementById('btn-edit-profile');
  const btnSoundToggle = document.getElementById('btn-sound-toggle');
  const soundIcon = document.getElementById('sound-icon');
  const soundLabel = document.getElementById('sound-label');

  const animationStage = document.getElementById('animation-stage');
  const toastEl = document.getElementById('toast');

  // ==================== INIT UI ====================
  function getInitialRoomFromUrl() {
    const pathMatch = window.location.pathname.match(/^\/r\/([a-zA-Z0-9-_]+)/);
    if (pathMatch) return pathMatch[1].toLowerCase();
    const params = new URLSearchParams(window.location.search);
    if (params.get('room')) return params.get('room').toLowerCase();
    return 'meow-lounge';
  }

  function getInviteUrl(roomId) {
    return `${window.location.origin}/r/${encodeURIComponent(roomId)}`;
  }

  function applySoundUI() {
    soundIcon.textContent = soundEnabled ? '🔊' : '🔇';
    soundLabel.textContent = soundEnabled ? 'Sounds On' : 'Muted';
  }

  function updatePfpPreviewUI() {
    if (customPfp) {
      pfpPreviewImg.src = customPfp;
      pfpPreviewWrap.classList.remove('hidden');
    } else {
      pfpPreviewImg.src = '';
      pfpPreviewWrap.classList.add('hidden');
    }
  }

  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, 2400);
  }

  function renderAvatarPicker() {
    avatarPicker.innerHTML = '';
    CAT_AVATARS.forEach((cat) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `avatar-option${!customPfp && cat.id === selectedCatId ? ' selected' : ''}`;
      btn.innerHTML = `${createCatSvg(cat.id, 38)}<span>${cat.name}</span>`;
      btn.addEventListener('click', () => {
        selectedCatId = cat.id;
        customPfp = null;
        localStorage.removeItem('purr_pfp');
        localStorage.setItem('purr_cat', cat.id);
        updatePfpPreviewUI();
        renderAvatarPicker();
      });
      avatarPicker.appendChild(btn);
    });
  }

  function renderStickers() {
    stickerGrid.innerHTML = '';
    const allStickers = [...DEFAULT_STICKERS, ...customStickers];
    allStickers.forEach((st) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sticker-item';
      if (st.image) {
        btn.innerHTML = `<img src="${st.image}" alt="${escapeHtml(st.lbl)}" style="width:36px;height:36px;object-fit:cover;border-radius:8px" /><span class="lbl">${escapeHtml(st.lbl)}</span>`;
      } else {
        btn.innerHTML = `<span class="em">${escapeHtml(st.em)}</span><span class="lbl">${escapeHtml(st.lbl)}</span>`;
      }
      btn.addEventListener('click', () => {
        if (!socket) return;
        socket.emit('send-message', {
          text: '',
          sticker: st.image ? null : st.em,
          stickerImage: st.image || null,
          animHint: st.hint || 'hearts'
        });
        stickerTray.classList.add('hidden');
      });
      stickerGrid.appendChild(btn);
    });
  }

  function renderSavedAnims() {
    savedAnimsList.innerHTML = '';
    customAnims.forEach((anim) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'saved-anim-chip';
      btn.textContent = `${anim.emoji} ${anim.caption || anim.style}`;
      btn.addEventListener('click', () => {
        if (!socket) return;
        socket.emit('send-message', {
          text: anim.caption ? `✨ ${anim.caption}` : '',
          sticker: anim.emoji,
          customAnim: anim
        });
        stickerTray.classList.add('hidden');
      });
      savedAnimsList.appendChild(btn);
    });
  }

  // Restore saved profile values
  inputName.value = localStorage.getItem('purr_name') || '';
  inputIg.value = localStorage.getItem('purr_ig') || '';
  inputRoom.value = currentRoom;
  applySoundUI();
  updatePfpPreviewUI();
  renderAvatarPicker();
  renderStickers();
  renderSavedAnims();

  inputPfpFile.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      customPfp = await resizeImageFile(file, 128, 0.8);
      localStorage.setItem('purr_pfp', customPfp);
      updatePfpPreviewUI();
      renderAvatarPicker();
      showToast('📸 Custom PFP ready!');
    } catch (_err) {
      showToast('Could not load that image');
    }
    inputPfpFile.value = '';
  });

  btnClearPfp.addEventListener('click', () => {
    customPfp = null;
    localStorage.removeItem('purr_pfp');
    updatePfpPreviewUI();
    renderAvatarPicker();
  });

  btnRandomRoom.addEventListener('click', () => {
    const pick = CUTE_ROOM_NAMES[Math.floor(Math.random() * CUTE_ROOM_NAMES.length)];
    const suffix = Math.floor(10 + Math.random() * 89);
    inputRoom.value = `${pick}-${suffix}`;
  });

  // Tray Tabs
  trayTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      trayTabs.forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      document.querySelectorAll('.tray-panel').forEach((p) => p.classList.add('hidden'));
      document.getElementById(`tab-${tab.dataset.tab}`).classList.remove('hidden');
    });
  });

  btnSaveEmojiSticker.addEventListener('click', () => {
    const em = customStickerEmoji.value.trim();
    const lbl = customStickerLabel.value.trim() || 'Custom';
    if (!em) {
      showToast('Enter an emoji for your sticker!');
      return;
    }
    customStickers.push({ em, lbl, hint: 'hearts' });
    if (customStickers.length > 24) customStickers.shift();
    localStorage.setItem('purr_custom_stickers', JSON.stringify(customStickers));
    customStickerEmoji.value = '';
    customStickerLabel.value = '';
    renderStickers();
    trayTabs[0].click();
    showToast('➕ Custom sticker added!');
  });

  inputCustomStickerFile.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const imgUrl = await resizeImageFile(file, 160, 0.82);
      const lbl = (file.name || 'Sticker').split('.')[0].slice(0, 10);
      customStickers.push({ image: imgUrl, lbl, hint: 'hearts' });
      if (customStickers.length > 24) customStickers.shift();
      localStorage.setItem('purr_custom_stickers', JSON.stringify(customStickers));
      renderStickers();
      trayTabs[0].click();
      showToast('🖼️ Custom image sticker added!');
    } catch (_err) {
      showToast('Could not load sticker image');
    }
    inputCustomStickerFile.value = '';
  });

  btnSendCustomAnim.addEventListener('click', () => {
    if (!socket) return;
    const anim = {
      style: customAnimStyle.value,
      emoji: customAnimEmoji.value.trim() || '🐾',
      caption: customAnimCaption.value.trim()
    };
    customAnims.unshift(anim);
    if (customAnims.length > 8) customAnims.pop();
    localStorage.setItem('purr_custom_anims', JSON.stringify(customAnims));
    renderSavedAnims();

    socket.emit('send-message', {
      text: anim.caption ? `✨ ${anim.caption}` : '',
      sticker: anim.emoji,
      customAnim: anim
    });
    stickerTray.classList.add('hidden');
  });

  // ==================== SOUND SYNTH ====================
  let audioCtx = null;
  function playMeowPop(pitch = 520) {
    if (!soundEnabled) return;
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      const now = audioCtx.currentTime;
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.35, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.9, now + 0.16);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    } catch (_e) {
      // Ignore audio errors on restricted browsers
    }
  }

  // ==================== FUNNY & CUTE CAT ANIMATIONS ====================
  function pickAnimationType(msg) {
    if (msg.customAnim) return 'custom';
    if (msg.animHint) return msg.animHint;
    const text = (msg.text || '').toLowerCase();
    if (/\b(hi|hey|hello|heyy|sup|yo|meow)\b/.test(text)) return 'peekaboo';
    if (/\b(lol|lmao|haha|hehe|rofl|funny|dead)\b/.test(text)) return 'zoomies';
    if (/\b(love|heart|cute|aww|miss|hug|kiss)\b/.test(text) || /❤️|💖|😻|🥰/.test(text)) return 'hearts';
    if (/\b(food|eat|hungry|snack|dinner|lunch|fish|sushi)\b/.test(text)) return 'fish';
    if (/\b(sleep|night|gn|tired|nap|bed|eepy)\b/.test(text)) return 'sleep';
    if (/\b(box|fit|sit|hide)\b/.test(text)) return 'box';
    if (/\b(slap|bap|bonk|fight|mad|angry)\b/.test(text)) return 'bap';

    const pool = ['zoomies', 'peekaboo', 'bap', 'yarn', 'hearts', 'loaf', 'box'];
    animCounter = (animCounter + 1) % pool.length;
    return pool[animCounter];
  }

  function spawnElement(cls, html, durationMs = 2400) {
    const el = document.createElement('div');
    el.className = cls;
    el.innerHTML = html;
    animationStage.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, durationMs);
    return el;
  }

  function playCustomAnimation(anim, catId) {
    const emoji = escapeHtml(anim.emoji || '🐾');
    const captionHtml = anim.caption
      ? `<span class="anim-caption" style="position:static">${escapeHtml(anim.caption)}</span>`
      : '';

    switch (anim.style) {
      case 'rain': {
        for (let i = 0; i < 12; i++) {
          setTimeout(() => {
            const drop = spawnElement('anim-rain-drop', emoji, 2300);
            drop.style.left = `${5 + Math.random() * 90}vw`;
          }, i * 110);
        }
        if (captionHtml) {
          spawnElement('anim-bounce-pop', captionHtml, 2100);
        }
        break;
      }
      case 'spin': {
        spawnElement(
          'anim-spin-burst',
          `<div style="font-size:3.2rem">${emoji}</div>${captionHtml}`,
          2100
        );
        break;
      }
      case 'bounce': {
        spawnElement(
          'anim-bounce-pop',
          `<div style="font-size:3.2rem">${emoji}</div>${captionHtml}`,
          2150
        );
        break;
      }
      case 'peekaboo': {
        spawnElement(
          'anim-peekaboo',
          `${captionHtml || '<span class="anim-caption" style="position:static;margin-bottom:4px">Peek-a-mew!</span>'}<div style="font-size:3.5rem">${emoji}</div>`,
          2450
        );
        break;
      }
      case 'zoomies':
      default: {
        spawnElement(
          'anim-zoomies',
          `<span style="font-size:2.6rem">${emoji}</span>${createCatSvg(catId || 'mochi', 50)}${captionHtml}`,
          2000
        );
        break;
      }
    }
  }

  function triggerCatAnimation(msg) {
    const type = pickAnimationType(msg);
    if (type === 'custom' && msg.customAnim) {
      playCustomAnimation(msg.customAnim, msg.catId);
      return;
    }

    const catSvg = createCatSvg(msg.catId || 'mochi', 58);

    switch (type) {
      case 'zoomies': {
        spawnElement(
          'anim-zoomies',
          `${catSvg}<span class="anim-caption" style="position:static">💨 *ZOOMIES!*</span>`,
          2000
        );
        [18, 36, 54, 72].forEach((vw, i) => {
          setTimeout(() => {
            const paw = spawnElement('anim-paw-trail', '🐾', 1200);
            paw.style.left = `${vw}vw`;
          }, i * 260);
        });
        break;
      }
      case 'peekaboo': {
        spawnElement(
          'anim-peekaboo',
          `<span class="anim-caption" style="position:static;margin-bottom:4px">Peek-a-mew! 👋</span>${createCatSvg(msg.catId, 74)}`,
          2450
        );
        break;
      }
      case 'bap': {
        spawnElement(
          'anim-bap',
          `<span style="font-size:2.8rem">🐾</span><span class="anim-caption" style="position:static">BAP BAP! 💥</span>`,
          1500
        );
        break;
      }
      case 'yarn': {
        spawnElement('anim-yarn', '🧶', 2200);
        setTimeout(() => {
          spawnElement('anim-zoomies', `${createCatSvg(msg.catId, 48)}`, 1900);
        }, 250);
        break;
      }
      case 'hearts': {
        const items = ['💖', '😻', '🐾', '✨', '💕', '🌸'];
        for (let i = 0; i < 7; i++) {
          setTimeout(() => {
            const p = spawnElement('anim-float-particle', items[i % items.length], 2000);
            p.style.left = `${15 + Math.random() * 70}vw`;
            p.style.bottom = `${75 + Math.random() * 40}px`;
          }, i * 110);
        }
        break;
      }
      case 'fish': {
        const items = ['🐟', '🍣', '🍤', '😸', '🐾'];
        for (let i = 0; i < 6; i++) {
          setTimeout(() => {
            const p = spawnElement('anim-float-particle', items[i % items.length], 2000);
            p.style.left = `${20 + Math.random() * 60}vw`;
            p.style.bottom = `${80 + Math.random() * 35}px`;
          }, i * 120);
        }
        break;
      }
      case 'sleep': {
        const items = ['💤', '🌙', '⭐', '😴', '🐾'];
        for (let i = 0; i < 5; i++) {
          setTimeout(() => {
            const p = spawnElement('anim-float-particle', items[i % items.length], 2100);
            p.style.left = `${25 + Math.random() * 50}vw`;
            p.style.bottom = `${85 + Math.random() * 30}px`;
          }, i * 160);
        }
        break;
      }
      case 'loaf': {
        spawnElement(
          'anim-loaf',
          `<div style="font-size:2.8rem">🍞🐱</div><span class="anim-caption" style="position:static">*chonky loaf*</span>`,
          2300
        );
        break;
      }
      case 'box': {
        spawnElement(
          'anim-box',
          `<div style="margin-bottom:-18px;z-index:1">${createCatSvg(msg.catId, 52)}</div><div style="font-size:2.8rem">📦</div><span class="anim-caption" style="position:static">if I fits, I sits!</span>`,
          2550
        );
        break;
      }
    }
  }

  // ==================== RENDER MESSAGES ====================
  function formatTime(ts) {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function appendSystemNotice(text) {
    const div = document.createElement('div');
    div.className = 'system-notice';
    div.textContent = text;
    messagesContainer.appendChild(div);
    scrollToBottom();
  }

  function renderReactionsBar(msg, barEl) {
    barEl.innerHTML = '';
    const entries = Object.entries(msg.reactions || {});
    entries.forEach(([emoji, userIds]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `reaction-chip${userIds.includes(selfId) ? ' active' : ''}`;
      btn.textContent = `${emoji} ${userIds.length}`;
      btn.addEventListener('click', () => {
        socket.emit('react-message', { messageId: msg.id, emoji });
      });
      barEl.appendChild(btn);
    });
  }

  function appendMessage(msg, animate = true) {
    const isSelf = msg.senderId === selfId;
    const row = document.createElement('div');
    row.className = `msg-row${isSelf ? ' self' : ''}`;
    row.dataset.messageId = msg.id;

    const avatar = document.createElement('div');
    avatar.className = 'msg-avatar';
    avatar.innerHTML = renderAvatarHtml(msg.pfp, msg.catId, 32);

    const content = document.createElement('div');
    content.className = 'msg-content';

    const meta = document.createElement('div');
    meta.className = 'msg-meta';
    const authorSpan = document.createElement('span');
    authorSpan.className = 'msg-author';
    authorSpan.textContent = isSelf ? `${msg.name} (You)` : msg.name;
    meta.appendChild(authorSpan);

    if (msg.igHandle) {
      const igSpan = document.createElement('span');
      igSpan.className = 'msg-ig';
      igSpan.textContent = `@${msg.igHandle}`;
      meta.appendChild(igSpan);
    }

    const timeSpan = document.createElement('span');
    timeSpan.textContent = formatTime(msg.ts);
    meta.appendChild(timeSpan);

    const reactBtn = document.createElement('button');
    reactBtn.type = 'button';
    reactBtn.className = 'quick-react-trigger';
    reactBtn.textContent = '🐾+';
    reactBtn.title = 'React';
    reactBtn.addEventListener('click', () => {
      const nextEmoji = QUICK_REACTIONS[Math.floor(Math.random() * QUICK_REACTIONS.length)];
      socket.emit('react-message', { messageId: msg.id, emoji: nextEmoji });
    });
    meta.appendChild(reactBtn);

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    if (msg.stickerImage) {
      const img = document.createElement('img');
      img.className = 'msg-sticker-img';
      img.src = msg.stickerImage;
      img.alt = 'Custom sticker';
      bubble.appendChild(img);
    }
    if (msg.sticker) {
      const st = document.createElement('div');
      st.className = 'msg-sticker';
      st.textContent = msg.sticker;
      bubble.appendChild(st);
    }
    if (msg.text) {
      const txt = document.createElement('div');
      txt.textContent = msg.text;
      bubble.appendChild(txt);
    }

    const reactionsBar = document.createElement('div');
    reactionsBar.className = 'msg-reactions-bar';
    renderReactionsBar(msg, reactionsBar);

    content.appendChild(meta);
    content.appendChild(bubble);
    content.appendChild(reactionsBar);

    row.appendChild(avatar);
    row.appendChild(content);
    messagesContainer.appendChild(row);
    scrollToBottom();

    if (animate) {
      triggerCatAnimation(msg);
      playMeowPop(isSelf ? 560 : 440);
    }
  }

  function scrollToBottom() {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  }

  // ==================== SOCKET CONNECTION ====================
  function connectAndJoin(name, igHandle, roomId) {
    if (socket) socket.disconnect();
    socket = io();

    socket.on('connect', () => {
      socket.emit('join-room', {
        name,
        igHandle,
        roomId,
        catId: selectedCatId,
        pfp: customPfp
      });
    });

    socket.on('room-joined', (data) => {
      selfId = data.selfId;
      currentRoom = data.roomId;
      const inviteUrl = getInviteUrl(currentRoom);
      window.history.replaceState({}, '', `/r/${encodeURIComponent(currentRoom)}`);
      headerRoomName.textContent = `#${currentRoom}`;
      inviteUrlDisplay.textContent = inviteUrl;

      const welcome = messagesContainer.querySelector('.welcome-banner');
      messagesContainer.innerHTML = '';
      if (welcome) messagesContainer.appendChild(welcome);

      (data.history || []).forEach((m) => appendMessage(m, false));
      renderUsers(data.users || []);
      joinModal.classList.add('hidden');
      messageInput.focus();
    });

    socket.on('room-users', (users) => {
      renderUsers(users);
    });

    socket.on('new-message', (msg) => {
      appendMessage(msg, true);
    });

    socket.on('message-reaction', ({ messageId, reactions }) => {
      const row = messagesContainer.querySelector(`[data-message-id="${messageId}"]`);
      if (!row) return;
      const bar = row.querySelector('.msg-reactions-bar');
      renderReactionsBar({ id: messageId, reactions }, bar);
    });

    socket.on('system-notice', (notice) => {
      appendSystemNotice(notice.text);
    });

    const typingUsers = new Map();
    socket.on('user-typing', ({ userId, name: uName, isTyping: typing }) => {
      if (typing) {
        typingUsers.set(userId, uName);
      } else {
        typingUsers.delete(userId);
      }
      if (typingUsers.size > 0) {
        const names = Array.from(typingUsers.values());
        typingText.textContent =
          names.length === 1
            ? `${names[0]} is kneading dough...`
            : `${names.slice(0, 2).join(', ')} are typing...`;
        typingIndicator.classList.remove('hidden');
      } else {
        typingIndicator.classList.add('hidden');
      }
    });
  }

  function renderUsers(users) {
    usersList.innerHTML = '';
    onlineCountBadge.textContent = users.length;
    headerOnlineMini.textContent = `${users.length} ${users.length === 1 ? 'cat' : 'cats'}`;
    users.forEach((u) => {
      const li = document.createElement('li');
      li.className = 'user-item';
      li.innerHTML = `
        <div class="user-avatar-box">${renderAvatarHtml(u.pfp, u.catId, 32)}</div>
        <div class="user-item-info">
          <div class="user-item-name">${escapeHtml(u.name)}${u.id === selfId ? ' (You)' : ''}</div>
          ${u.igHandle ? `<div class="user-item-ig">@${escapeHtml(u.igHandle)}</div>` : ''}
        </div>
        <span class="online-dot"></span>
      `;
      usersList.appendChild(li);
    });
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  // ==================== EVENT LISTENERS ====================
  joinForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = inputName.value.trim() || 'Mochi';
    const igHandle = inputIg.value.trim().replace(/^@+/, '');
    const roomId = inputRoom.value.trim() || 'meow-lounge';

    localStorage.setItem('purr_name', name);
    localStorage.setItem('purr_ig', igHandle);
    connectAndJoin(name, igHandle, roomId);
  });

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = messageInput.value.trim();
    if (!text || !socket) return;
    socket.emit('send-message', { text });
    messageInput.value = '';
    if (isTyping) {
      isTyping = false;
      socket.emit('typing', false);
    }
  });

  messageInput.addEventListener('input', () => {
    if (!socket) return;
    if (!isTyping) {
      isTyping = true;
      socket.emit('typing', true);
    }
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
      isTyping = false;
      socket.emit('typing', false);
    }, 1500);
  });

  btnStickerToggle.addEventListener('click', () => {
    stickerTray.classList.toggle('hidden');
  });
  btnCloseTray.addEventListener('click', () => {
    stickerTray.classList.add('hidden');
  });

  function openSidebar() {
    sidebar.classList.add('open');
    sidebarBackdrop.classList.remove('hidden');
  }
  function closeSidebar() {
    sidebar.classList.remove('open');
    sidebarBackdrop.classList.add('hidden');
  }

  btnOpenSidebar.addEventListener('click', openSidebar);
  btnCloseSidebar.addEventListener('click', closeSidebar);
  sidebarBackdrop.addEventListener('click', closeSidebar);

  async function copyInviteLink() {
    const url = getInviteUrl(currentRoom);
    try {
      await navigator.clipboard.writeText(url);
      showToast('🐾 Invite link copied! Paste it in Instagram DM!');
    } catch (_e) {
      showToast(`Share: ${url}`);
    }
  }

  btnCopyInvite.addEventListener('click', copyInviteLink);
  btnHeaderInvite.addEventListener('click', copyInviteLink);
  btnShareInvite.addEventListener('click', async () => {
    const url = getInviteUrl(currentRoom);
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join my PurrChat room! 🐱',
          text: `Come chat with me in #${currentRoom} on PurrChat!`,
          url
        });
      } catch (_e) {
        copyInviteLink();
      }
    } else {
      copyInviteLink();
    }
  });

  btnEditProfile.addEventListener('click', () => {
    closeSidebar();
    joinModal.classList.remove('hidden');
  });

  btnSoundToggle.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    localStorage.setItem('purr_sound', soundEnabled ? 'on' : 'off');
    applySoundUI();
    if (soundEnabled) playMeowPop(580);
  });
})();
