(function () {
  const STORAGE_KEY = 'cyd_noel_disabled';
  let isDisabled = localStorage.getItem(STORAGE_KEY) === 'true';

  // 1. CSS DÂY ĐÈN LED & NÚT BẬT/TẮT
  const style = document.createElement('style');
  style.id = 'cyd-noel-style';
  style.textContent = `
    .cyd-lightrope {
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      position: fixed;
      top: -15px;
      left: 0;
      z-index: 99998;
      margin: 0;
      padding: 0;
      pointer-events: none;
      width: 100%;
      transition: opacity 0.3s ease;
    }
    .cyd-lightrope li {
      position: relative;
      animation-fill-mode: both;
      animation-iteration-count: infinite;
      list-style: none;
      margin: 0 18px;
      padding: 0;
      display: inline-block;
      width: 10px;
      height: 22px;
      border-radius: 50%;
      background: #00f7a5;
      box-shadow: 0px 4px 18px 2px #00f7a5;
      animation-name: cyd-flash-1;
      animation-duration: 2s;
    }
    .cyd-lightrope li:nth-child(2n+1) {
      background: #00ffff;
      box-shadow: 0px 4px 18px 2px rgba(0, 255, 255, 0.5);
      animation-name: cyd-flash-2;
      animation-duration: 0.4s;
    }
    .cyd-lightrope li:nth-child(4n+2) {
      background: #f70094;
      box-shadow: 0px 4px 18px 2px #f70094;
      animation-name: cyd-flash-3;
      animation-duration: 1.1s;
    }
    .cyd-lightrope li:nth-child(odd) {
      animation-duration: 1.8s;
    }
    .cyd-lightrope li:nth-child(3n+1) {
      animation-duration: 1.4s;
    }
    .cyd-lightrope li:before {
      content: "";
      position: absolute;
      background: #222;
      width: 8px;
      height: 7px;
      border-radius: 3px;
      top: -4px;
      left: 1px;
    }
    .cyd-lightrope li:after {
      content: "";
      top: -12px;
      left: 7px;
      position: absolute;
      width: 46px;
      height: 15px;
      border-bottom: solid #222 2px;
      border-radius: 50%;
    }
    .cyd-lightrope li:last-child:after {
      content: none;
    }
    @keyframes cyd-flash-1 {
      0%, 100% { background: #00f7a5; box-shadow: 0px 4px 18px 2px #00f7a5; }
      50% { background: rgba(0, 247, 165, 0.4); box-shadow: 0px 4px 18px 2px rgba(0, 247, 165, 0.2); }
    }
    @keyframes cyd-flash-2 {
      0%, 100% { background: #ff3b3b; box-shadow: 0px 4px 18px 2px #ff3b3b; }
      50% { background: rgba(255, 59, 59, 0.4); box-shadow: 0px 4px 18px 2px rgba(255, 59, 59, 0.2); }
    }
    @keyframes cyd-flash-3 {
      0%, 100% { background: #ffd700; box-shadow: 0px 4px 18px 2px #ffd700; }
      50% { background: rgba(255, 215, 0, 0.4); box-shadow: 0px 4px 18px 2px rgba(255, 215, 0, 0.2); }
    }

    #cyd-noel-toggle {
      position: fixed;
      bottom: 16px;
      left: 16px;
      z-index: 99999;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      border: 1px solid rgba(255, 255, 255, 0.25);
      background: rgba(20, 25, 35, 0.75);
      backdrop-filter: blur(6px);
      color: #fff;
      font-size: 16px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 12px rgba(0,0,0,0.25);
      transition: transform 0.2s ease, opacity 0.2s ease;
      opacity: 0.7;
    }
    #cyd-noel-toggle:hover {
      opacity: 1;
      transform: scale(1.08);
    }
    .cyd-noel-hidden {
      display: none !important;
    }
  `;
  document.head.appendChild(style);

  // 2. DÂY ĐÈN LED
  const lightrope = document.createElement('ul');
  lightrope.className = 'cyd-lightrope';
  const bulbCount = Math.ceil(window.innerWidth / 44) + 2;
  for (let i = 0; i < bulbCount; i++) {
    lightrope.appendChild(document.createElement('li'));
  }
  document.body.appendChild(lightrope);

  window.addEventListener('scroll', () => {
    if (isDisabled) return;
    lightrope.style.opacity = window.scrollY > 80 ? '0.25' : '1';
  }, { passive: true });

  // 3. CANVAS TUYẾT RƠI
  const canvas = document.createElement('canvas');
  canvas.id = 'cyd-snow-canvas';
  Object.assign(canvas.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
    zIndex: '99997'
  });
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  let width = (canvas.width = window.innerWidth);
  let height = (canvas.height = window.innerHeight);

  const isMobile = width < 768;
  const maxFlakes = isMobile ? 35 : 75;
  const flakes = [];

  for (let i = 0; i < maxFlakes; i++) {
    flakes.push({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 2.5 + 1,
      d: Math.random() * maxFlakes,
      opacity: Math.random() * 0.6 + 0.3
    });
  }

  let angle = 0;
  let animationFrameId = null;

  function drawSnow() {
    if (isDisabled) return;
    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < maxFlakes; i++) {
      const f = flakes[i];
      ctx.beginPath();
      ctx.fillStyle = `rgba(255, 255, 255, ${f.opacity})`;
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2, true);
      ctx.fill();
    }
    updateSnow();
    animationFrameId = requestAnimationFrame(drawSnow);
  }

  function updateSnow() {
    angle += 0.008;
    for (let i = 0; i < maxFlakes; i++) {
      const f = flakes[i];
      f.y += Math.cos(angle + f.d) + 0.6 + f.r / 3;
      f.x += Math.sin(angle) * 0.8;

      if (f.x > width + 5 || f.x < -5 || f.y > height) {
        if (i % 3 > 0) {
          flakes[i] = { x: Math.random() * width, y: -10, r: f.r, d: f.d, opacity: f.opacity };
        } else if (Math.sin(angle) > 0) {
          flakes[i] = { x: -5, y: Math.random() * height, r: f.r, d: f.d, opacity: f.opacity };
        } else {
          flakes[i] = { x: width + 5, y: Math.random() * height, r: f.r, d: f.d, opacity: f.opacity };
        }
      }
    }
  }

  window.addEventListener('resize', () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  });

  // 4. NÚT BẬT/TẮT
  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'cyd-noel-toggle';
  toggleBtn.type = 'button';
  toggleBtn.title = 'Bật/Tắt hiệu ứng Giáng sinh';
  toggleBtn.innerHTML = '❄️';
  document.body.appendChild(toggleBtn);

  function applyState() {
    if (animationFrameId) {
      cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }
    if (isDisabled) {
      lightrope.classList.add('cyd-noel-hidden');
      canvas.classList.add('cyd-noel-hidden');
      toggleBtn.style.filter = 'grayscale(100%)';
    } else {
      lightrope.classList.remove('cyd-noel-hidden');
      canvas.classList.remove('cyd-noel-hidden');
      toggleBtn.style.filter = 'none';
      drawSnow();
    }
  }

  toggleBtn.addEventListener('click', () => {
    isDisabled = !isDisabled;
    localStorage.setItem(STORAGE_KEY, isDisabled);
    applyState();
  });

  applyState();
})();
