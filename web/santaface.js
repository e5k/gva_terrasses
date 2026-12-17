// 32×32 Santa face, original pixel art: smile, blink, surprised (one char per pixel, '.' = empty)
const FACE_PAL = {"K": "#1a0f14", "R": "#c8322a", "r": "#8a1c1c", "h": "#ec6250", "W": "#f9f6ee", "w": "#cdcac4", "g": "#969ca0", "S": "#f2c09a", "s": "#d6926e", "p": "#ea6e6a", "E": "#1e2438", "e": "#ffffff", "M": "#5a161a", "T": "#e05050"};
const FACES = {
  smile: [
    "......................KKK.......",
    "....................KKrrrKK.....",
    "..................KKRRrrWWWK....",
    "...............KKKRRRRrWWWWWK...",
    ".............KKhhhRRRRrWWWWwK...",
    "............KhhhRRRRRRrWWWwwK...",
    "..........KKhhRRRRRRRRRrWwwK....",
    "........KKhhRRRRRRRRRRRrrKK.....",
    ".......KhhhRRRRRRRRRRRRRrrK.....",
    ".....KKhhRRRRRRRRRRRRRRRRrrK....",
    "....KhhhRWWWWwWWWWWWWWWWRrrrK...",
    "...KhhWWWWWwWWWWWWWWWWwWWWWrrK..",
    "....KWWWWwWWWWWWWWWWwWWWWWWWK...",
    ".....KKwwwwwwwwwwwwwwwwwwwKK....",
    ".......KKKSEESSSSSSEEssKKK......",
    "......KssSESSESSSSESSEsssK......",
    "......KssSSSSSSSSSSSSssssK......",
    "......KWWWSSSSShppSSSsswWWK.....",
    ".....KwWWppppSSpppSSppppWWwK....",
    ".....KwWWWWWWWWWsWWWWWWWWWwK....",
    ".....KwWWwwwwwwwwwwwwwwwwWwK....",
    "....KwwwWgggggggWgggggggWWwwK...",
    ".....KwWWWWWWMMMMMMMWWWWWWwK....",
    ".....KwWWWWWwWMTTTMWWWWWWwwK....",
    ".....KwWwWWWWWWWWWWWWwWWWWwK....",
    "......KWWWWWWWWWWwWWWWWWWWK.....",
    "......KWWWWWWwWWWWWWWWWWWWK.....",
    ".......KWwWWWWWWWWWWWWwWWK......",
    "........KwWWWwwWWWwwWWwwK.......",
    ".........KKWwKKWWwKKWWKK........",
    "...........KK.KwwK..KK..........",
    "...............KK..............."],
  blink: [
    "......................KKK.......",
    "....................KKrrrKK.....",
    "..................KKRRrrWWWK....",
    "...............KKKRRRRrWWWWWK...",
    ".............KKhhhRRRRrWWWWwK...",
    "............KhhhRRRRRRrWWWwwK...",
    "..........KKhhRRRRRRRRRrWwwK....",
    "........KKhhRRRRRRRRRRRrrKK.....",
    ".......KhhhRRRRRRRRRRRRRrrK.....",
    ".....KKhhRRRRRRRRRRRRRRRRrrK....",
    "....KhhhRWWWWwWWWWWWWWWWRrrrK...",
    "...KhhWWWWWwWWWWWWWWWWwWWWWrrK..",
    "....KWWWWwWWWWWWWWWWwWWWWWWWK...",
    ".....KKwwwwwwwwwwwwwwwwwwwKK....",
    ".......KKKSSSSSSSSSSSssKKK......",
    "......KssSEEEESSSSEEEEsssK......",
    "......KssSSSSSSSSSSSSssssK......",
    "......KWWWSSSSShppSSSsswWWK.....",
    ".....KwWWppppSSpppSSppppWWwK....",
    ".....KwWWWWWWWWWsWWWWWWWWWwK....",
    ".....KwWWwwwwwwwwwwwwwwwwWwK....",
    "....KwwwWgggggggWgggggggWWwwK...",
    ".....KwWWWWWWMMMMMMMWWWWWWwK....",
    ".....KwWWWWWwWMTTTMWWWWWWwwK....",
    ".....KwWwWWWWWWWWWWWWwWWWWwK....",
    "......KWWWWWWWWWWwWWWWWWWWK.....",
    "......KWWWWWWwWWWWWWWWWWWWK.....",
    ".......KWwWWWWWWWWWWWWwWWK......",
    "........KwWWWwwWWWwwWWwwK.......",
    ".........KKWwKKWWwKKWWKK........",
    "...........KK.KwwK..KK..........",
    "...............KK..............."],
  surprised: [
    "......................KKKWWWK...",
    "....................KKrrWWWWWK..",
    "..................KKRRrrWWWWwK..",
    "...............KKKRRRRrrWWWwwK..",
    ".............KKhhhRRRRrrKWwwK...",
    "............KhhhRRRRRRrrrKKK....",
    "..........KKhhRRRRRRRRRrrK......",
    "........KKhhRRRRRRRRRRRrrK......",
    ".......KhhhRRRRRRRRRRRRRrrK.....",
    ".....KKhhRRRRRRRRRRRRRRRRrrK....",
    "....KhhhRWWWWwWWWWWWWWWWRrrrK...",
    "...KhhWWWWWWWWWWWWWWWWwWWWWrrK..",
    "....KWWWWwWWWWWWWWWWwWWWWWWWK...",
    ".....KKwwwweewwwwwweewwwwwKK....",
    ".......KKKeEEeSSSSeEEesKKK......",
    "......KssSeEEeSSSSeEEesssK......",
    "......KssSSeeSSSSSSeessssK......",
    "......KWWWSSSSShppSSSsswWWK.....",
    ".....KwWWppppSSpppSSppppWWwK....",
    ".....KwWWWWWWWWWsWWWWWWWWWwK....",
    ".....KwWWwwwwwwwwwwwwwwwwWwK....",
    "....KwwwWgggggggKgggggggWWwwK...",
    ".....KwWWWWWWWWKMKWWWWWWWWwK....",
    ".....KwWWWWWwWWMMMWWWWWWWwwK....",
    ".....KwWwWWWWWWTTMWWWwWWWWwK....",
    "......KWWWWWWWWKKKWWWWWWWWK.....",
    "......KWWWWWWwWWWWWWWWWWWWK.....",
    ".......KWwWWWWWWWWWWWWwWWK......",
    "........KwWWWwwWWWwwWWwwK.......",
    ".........KKWwKKWWwKKWWKK........",
    "...........KK.KwwK..KK..........",
    "...............KK..............."],
};

// smiling, blinking, surprised, then a white flash and the face bursts into pixels; loops. Returns a stop function.
export function santaFace(canvas, sfx) {
  const S = 32, g = canvas.getContext("2d"), W = canvas.width, H = canvas.height, k = Math.floor(Math.min(W, H) / 48);
  const ox = Math.round((W - S * k) / 2), oy = Math.round((H - S * k) / 2);
  g.imageSmoothingEnabled = false;
  const FIRE = ["#fff6dc", "#edb957", "#ff6a3a", "#b84e25", "#f9f6ee"];
  let bits = [], t0 = performance.now(), raf = 0, boomed = false;
  function draw(face, dx = 0, dy = 0, flat) {
    FACES[face].forEach((row, y) => { for (let x = 0; x < S; x++) { const c = row[x]; if (c === ".") continue;
      g.fillStyle = flat || FACE_PAL[c]; g.fillRect(ox + (x + dx) * k, oy + (y + dy) * k, k, k); } });
  }
  function burst() {
    bits = [];
    FACES.surprised.forEach((row, y) => { for (let x = 0; x < S; x++) { const c = row[x]; if (c === ".") continue;
      const a = Math.atan2(y - 17, x - 16) + (Math.random() - 0.5) * 0.6, v = 0.25 + Math.random() * 0.9;
      bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.35, c: FACE_PAL[c] }); } });
    for (let n = 0; n < 160; n++) {
      const a = Math.random() * 7, v = 0.6 + Math.random() * 1.4;
      bits.push({ x: 16, y: 17, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: FIRE[n % FIRE.length], fire: 1 });
    }
  }
  let lastStep = -1;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const t = ((now - t0) / 1000) % 4.6, step = Math.floor(t * 12);   // 12 fps, like an old console
    if (step === lastStep) return; lastStep = step;
    g.clearRect(0, 0, W, H);
    if (t < 1.6) { draw(t > 0.95 && t < 1.1 ? "blink" : "smile"); boomed = false; return; }
    if (t < 2.4) { draw("surprised", step % 2 ? 1 : -1, step % 4 < 2 ? 0 : -1); return; }
    if (t < 2.55) { draw("surprised", 0, 0, step % 2 ? "#ffffff" : "#edb957"); if (!boomed) { boomed = true; burst(); sfx?.(); } return; }
    for (const b of bits) {
      b.x += b.vx * 1.6; b.y += b.vy * 1.6; b.vy += 0.06;
      if (b.fire && Math.random() < 0.08) continue;
      g.fillStyle = b.c; g.fillRect(ox + Math.round(b.x) * k, oy + Math.round(b.y) * k, k, k);
    }
  }
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}
