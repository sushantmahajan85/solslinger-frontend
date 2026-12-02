import { Application, Assets, Container, Graphics, MeshPlane, Sprite, Texture } from 'pixi.js';

/**
 * A barmaid walks in with a full tray and sets one glass down in front of the viewer.
 * She is a single painted figure on a bent mesh, so hips, skirt and shoulders sway as she walks;
 * the glass she serves is its own sprite. Artwork and licence: assets-source/barmaid.
 */
const BODY = { w: 810, h: 1280 };
// Points in the artwork's own pixels: where the glass stands on the tray, and the line the table hides below.
const GLASS_FOOT = { x: 411, y: 900 };
const WAIST_LINE = 1010;
const CENTRE_X = 415;
// The glass image is three times the size it appears on the tray.
const GLASS_SCALE = 1 / 3;
const COLS = 9;
const ROWS = 25;

const WALK_SECONDS = 4.4;
const SERVE_SECONDS = 2;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const bump = (v: number, centre: number, width: number) => Math.exp(-(((v - centre) / width) ** 2));

export interface WaiterHandle {
  destroy: () => void;
}

function softDot(inner: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, inner);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  return Texture.from(canvas);
}

/** Resolves once the art is loaded and she has started walking; `onServed` fires when the glass is down. */
export async function createWaiterScene(host: HTMLElement, onServed: () => void): Promise<WaiterHandle> {
  const app = new Application();
  await app.init({
    backgroundAlpha: 0,
    resizeTo: host,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
  });
  let textures: Texture[];
  try {
    textures = await Promise.all(['saloon', 'barmaid', 'barmaid-glass'].map((name) => Assets.load<Texture>(`/scene/${name}.webp`)));
  } catch (err) {
    app.destroy(true, { children: true });
    throw err;
  }
  const [saloonTex, bodyTex, glassTex] = textures;
  app.canvas.style.cssText = 'display:block;width:100%;height:100%';
  host.appendChild(app.canvas);

  const back = new Sprite(saloonTex);
  back.anchor.set(0.5);
  back.tint = 0x8f8377;
  const glowTex = softDot('rgba(255,178,84,0.85)');
  const room = new Container();
  room.addChild(back);
  const lamps = [0.146, 0.344, 0.659, 0.857].map((x) => {
    const lamp = new Sprite(glowTex);
    lamp.anchor.set(0.5);
    lamp.blendMode = 'add';
    lamp.position.set((x - 0.5) * saloonTex.width, -0.26 * saloonTex.height);
    lamp.scale.set(3.2);
    room.addChild(lamp);
    return lamp;
  });

  const walker = new Container();
  const figure = new Container();
  figure.position.set(-CENTRE_X, -WAIST_LINE);
  const body = new MeshPlane({ texture: bodyTex, verticesX: COLS, verticesY: ROWS });
  const vertices = body.geometry.getAttribute('aPosition').buffer;
  const rest = new Float32Array(vertices.data as Float32Array);
  const carried = new Sprite(glassTex);
  carried.anchor.set(0.489, 0.952);
  carried.scale.set(GLASS_SCALE);
  figure.addChild(body, carried);
  walker.addChild(figure);

  // The viewer's own table edge across the foreground.
  const table = new Graphics();
  const servedShadow = new Sprite(softDot('rgba(0,0,0,0.9)'));
  servedShadow.anchor.set(0.5);
  servedShadow.alpha = 0;
  const served = new Sprite(glassTex);
  served.anchor.set(0.489, 0.952);
  served.visible = false;
  const halo = new Sprite(softDot('rgba(255,190,90,0.75)'));
  halo.anchor.set(0.5);
  halo.blendMode = 'add';
  halo.alpha = 0;

  const motes = Array.from({ length: 26 }, (_, i) => {
    const mote = new Sprite(glowTex);
    mote.anchor.set(0.5);
    mote.blendMode = 'add';
    mote.scale.set(0.03 + (i % 5) * 0.014);
    return { mote, x: (i * 0.618) % 1, y: (i * 0.381) % 1, speed: 0.012 + (i % 7) * 0.004 };
  });
  app.stage.addChild(room, walker, table, halo, servedShadow, served, ...motes.map((m) => m.mote));

  let time = 0;
  let announced = false;
  let tableKey = '';
  let pickedUp: { x: number; y: number; scale: number } | null = null;

  const tick = () => {
    const dt = Math.min(app.ticker.deltaMS / 1000, 0.05);
    time += dt;
    const W = app.screen.width;
    const H = app.screen.height;
    const walk = clamp(time / WALK_SECONDS);
    const serve = clamp((time - WALK_SECONDS) / SERVE_SECONDS);
    const p = smooth(walk);
    // Steps fade out as she comes to a stop.
    const power = 1 - smooth((walk - 0.8) / 0.2);
    const stride = time * 5.4;
    const breath = Math.sin(time * 1.8);
    // Leans in to serve, then straightens.
    const bow = Math.sin(Math.PI * clamp(serve * 1.15)) * 30;

    // Slow push-in on the room.
    room.position.set(W / 2 + lerp(W * 0.015, 0, p), H * 0.48);
    room.scale.set(Math.max(W / saloonTex.width, H / saloonTex.height) * lerp(1.06, 1.16, p));
    lamps.forEach((lamp, i) => {
      lamp.alpha = 0.34 + Math.sin(time * 3.1 + i * 1.7) * 0.05 + Math.sin(time * 11 + i * 2.3) * 0.025;
    });

    // Phones have a taller caption, so the table sits higher there.
    const top = H * (W < 561 ? 0.69 : 0.8);
    const near = Math.min((top * 0.86) / (WAIST_LINE - 100), W / 660);
    const scale = near * lerp(0.72, 1, p);
    walker.scale.set(scale);
    walker.x = lerp(W + 360 * near, W * 0.5, p) + Math.sin(stride) * 8 * scale * power;
    walker.y = top + 26 * scale - Math.abs(Math.sin(stride)) * 16 * scale * power + bow * 0.3 * scale;
    walker.rotation = Math.sin(stride) * 0.014 * power - 0.02 * power * p;
    // She steps out of the shadows into the lantern light.
    const light = lerp(0.42, 1, p);
    body.tint = (Math.round(255 * light) << 16) | (Math.round(250 * light) << 8) | Math.round(236 * light);
    carried.tint = body.tint;

    /** Where a point of the painting has moved to this frame. */
    const bend = (x: number, y: number): [number, number] => {
      const v = y / BODY.h;
      // Hips lead, shoulders counter, the skirt trails behind.
      const hips = bump(v, 0.68, 0.16) * Math.sin(stride) * 9;
      const shoulders = bump(v, 0.36, 0.14) * Math.sin(stride + Math.PI) * 5;
      const skirt = Math.max(0, v - 0.74) * 4 * Math.sin(stride - 0.9) * 20;
      const head = bump(v, 0.2, 0.1) * Math.sin(stride * 0.5 + 0.6) * 4;
      const chest = bump(v, 0.45, 0.08) * breath * 0.006;
      const lift = Math.max(0, 0.72 - v) * 1.5;
      // Nearer parts grow a little as she leans over the table.
      const reach = bump(v, 0.66, 0.2) * (bow / 30) * 0.035;
      return [
        x + (hips + shoulders + skirt) * power + head * (0.3 + 0.7 * power) + (x - CENTRE_X) * (chest + reach),
        y + lift * (bow - breath * 2.2),
      ];
    };
    const verts = vertices.data as Float32Array;
    for (let i = 0; i < verts.length; i += 2) {
      [verts[i], verts[i + 1]] = bend(rest[i], rest[i + 1]);
    }
    vertices.update();
    carried.position.set(...bend(GLASS_FOOT.x, GLASS_FOOT.y));
    carried.rotation = Math.sin(stride + 0.6) * 0.02 * power;

    if (tableKey !== `${W}x${H}`) {
      tableKey = `${W}x${H}`;
      table
        .clear()
        .ellipse(W / 2, top + H * 0.4, W * 0.82, H * 0.4)
        .fill({ color: 0x180b06 })
        .stroke({ color: 0x6b3a1c, width: 10 })
        .ellipse(W / 2, top + H * 0.415, W * 0.8, H * 0.385)
        .fill({ color: 0x2a130a });
    }

    // The glass leaves the tray and is set down on the table.
    const slide = clamp((serve - 0.3) / 0.55);
    if (slide > 0) {
      if (!pickedUp) {
        const at = carried.getGlobalPosition();
        pickedUp = { x: at.x, y: at.y, scale: scale * GLASS_SCALE };
        carried.visible = false;
        served.visible = true;
      }
      const t = smooth(slide);
      const size = lerp(pickedUp.scale, Math.min(H / 2500, W / 1500), t);
      const restX = W * 0.5 - near * 10;
      const restY = top + H * 0.075;
      served.position.set(lerp(pickedUp.x, restX, t), lerp(pickedUp.y, restY, t) - Math.sin(Math.PI * t) * H * 0.045);
      served.scale.set(size);
      // A small wobble as it touches down.
      const touched = Math.max(0, time - WALK_SECONDS - SERVE_SECONDS * 0.85);
      served.rotation = Math.sin(slide * Math.PI) * -0.05 + (touched > 0 ? Math.sin(touched * 22) * 0.025 * Math.exp(-touched * 5) : 0);
      servedShadow.position.set(restX, restY + 2);
      servedShadow.scale.set(size * 2.6, size * 0.5);
      servedShadow.alpha = t * t * 0.85;
      halo.position.set(restX, restY - 260 * size);
      halo.scale.set(size * 7);
      halo.alpha = t * (0.36 + breath * 0.07);
    }

    for (const m of motes) {
      m.y = (m.y - m.speed * dt + 1) % 1;
      m.mote.position.set((m.x + Math.sin(time * 0.4 + m.x * 20) * 0.02) * W, m.y * H);
      m.mote.alpha = 0.5 * Math.sin(Math.PI * m.y);
    }

    if (serve >= 1 && !announced) {
      announced = true;
      onServed();
    }
  };
  app.ticker.add(tick);

  return {
    destroy: () => {
      app.ticker.remove(tick);
      // Loaded textures stay in the shared cache for the next round.
      app.destroy(true, { children: true });
    },
  };
}
