import { useEffect, useRef } from "react";
import { useTheme } from "../context/ThemeContext";

// Orthographic projection of Natural Earth land samples, with elevated great-circle routes.
export function NetworkHero3D() {
  const ref = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();
  useEffect(() => {
    const canvas = ref.current!,
      c = canvas.getContext("2d")!;
    const light = theme === "light",
      reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const d = Math.PI / 180,
      R = 247;
    const nodes = [
      [78, 20],
      [55, 25],
      [104, 1],
      [13, 52],
      [31, 30],
      [121, 31],
      [36, -1],
      [73, 32],
      [91, 24],
      [114, -8],
      [140, 35],
      [-2, 52],
      [18, -34],
      [46, 41],
      [100, 15],
      [62, 55],
      [28, 59],
      [80, 8],
    ];
    const routes = [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [0, 5],
      [0, 6],
      [0, 7],
      [0, 8],
      [0, 9],
      [0, 10],
      [1, 11],
      [1, 6],
      [2, 10],
      [3, 4],
      [6, 12],
      [4, 13],
      [9, 14],
      [8, 15],
      [13, 15],
      [1, 16],
      [17, 6],
      [17, 2],
      [3, 15],
      [5, 7],
      [6, 11],
    ];
    let frame = 0,
      last = 0,
      yaw = 72,
      tilt = 21,
      drag = false,
      start = 0,
      offset = 0,
      pts: number[][] = [],
      visible = true;
    const vector = (x: number, y: number) => [
      Math.sin(x * d) * Math.cos(y * d),
      Math.sin(y * d),
      Math.cos(x * d) * Math.cos(y * d),
    ];
    const points = nodes.map(([x, y]) => vector(x, y));
    const arcs = routes.map(([a, b]) =>
      Array.from({ length: 51 }, (_, i) => {
        const t = i / 50,
          p = points[a].map((v, j) => v * (1 - t) + points[b][j] * t);
        const k =
          (1 + (0.07 + ((a + b) % 5) * 0.035) * Math.sin(Math.PI * t)) /
          Math.hypot(...p);
        return p.map((n) => n * k);
      }),
    );
    let disposed = false;
    fetch("/earth.json")
      .then((r) => r.json())
      .then((v: number[]) => {
        for (let i = 0; i < v.length; i += 2)
          pts.push(vector(v[i] / 10, v[i + 1] / 10));
        draw(0);
      });
    const draw = (time: number) => {
      if (disposed) return;
      const ratio = Math.min(2, devicePixelRatio),
        w = 700 * ratio,
        h = 620 * ratio;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      c.setTransform(ratio, 0, 0, ratio, w / 2, h / 2);
      c.clearRect(-350, -310, 700, 620);
      const angle =
          (yaw + (drag || reduce ? 0 : Math.sin(time / 9800) * 5)) * d,
        ca = Math.cos(angle),
        sa = Math.sin(angle),
        cb = Math.cos(tilt * d),
        sb = Math.sin(tilt * d);
      function project([x, y, z]: number[]) {
        const p = x * sa + z * ca;
        return [(x * ca - z * sa) * R, (p * sb - y * cb) * R, p * cb + y * sb];
      }
      const circle = (x: number, y: number, r: number) => {
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
      };
      const blue = light ? "#0078ac" : "#40dbff",
        red = light ? "#dd2045" : "#ff4759";
      let gradient = c.createRadialGradient(-12, -74, 20, 0, 0, R);
      gradient.addColorStop(0, light ? "#defaff" : "#063451");
      gradient.addColorStop(0.87, light ? "#c8f1ff" : "#041530");
      gradient.addColorStop(1, light ? "#99d7ed" : "#064872");
      circle(0, 0, R);
      c.fillStyle = gradient;
      c.shadowColor = "#008bff";
      c.shadowBlur = 34;
      c.fill();
      c.shadowBlur = 0;
      c.strokeStyle = blue;
      c.lineWidth = 1;
      c.stroke();
      for (let i = 0; i < 2; i++) {
        circle(0, 0, R + 18 + i * 26);
        c.globalAlpha = 0.22;
        c.setLineDash(i ? [2, 7] : []);
        c.stroke();
      }
      c.setLineDash([]);
      c.globalAlpha = 0.16;
      c.lineWidth = 0.6;
      for (let i = -180; i < 180; i += 15) {
        c.beginPath();
        for (let j = -180; j <= 180; j += 3) {
          const [x, y, z] = project(
            Math.abs(i) <= 75 ? vector(j, i) : vector(i, j),
          );
          if (z > 0) c.lineTo(x, y);
          else c.moveTo(x, y);
        }
        c.stroke();
      }
      c.fillStyle = blue;
      for (const p of pts) {
        const [x, y, z] = project(p);
        if (z <= 0) continue;
        c.globalAlpha = 0.42 + 0.49 * z;
        const size = 1.25 + z * 1.5;
        c.fillRect(x, y, size, size);
      }
      arcs.forEach((arc, i) => {
        const alert = i === 2 || i === 5 || i === 12 || i === 9;
        const color = alert ? red : blue;
        c.strokeStyle = color;
        c.globalAlpha = alert ? 0.97 : 0.62;
        c.lineWidth = alert ? 1.8 : 1.05;
        c.beginPath();
        for (const p of arc) {
          const [x, y, z] = project(p);
          if (z > 0) c.lineTo(x, y);
          else c.moveTo(x, y);
        }
        c.stroke();
        const [x, y, z] = project(arc[Math.floor((time / 63 + i * 7) % 50)]);
        if (z > 0) {
          c.shadowColor = color;
          c.shadowBlur = 8;
          c.fillStyle = light ? color : "#fff";
          circle(x, y, 1.8);
          c.fill();
          c.shadowBlur = 0;
        }
      });
      points.forEach((p, i) => {
        const [x, y, z] = project(p);
        if (z <= 0) return;
        const color = [0, 3, 10, 6].includes(i) ? red : blue;
        c.fillStyle = color;
        c.strokeStyle = color;
        c.lineWidth = 1;
        c.globalAlpha = 0.5;
        circle(x, y, i ? 7 : 15);
        c.stroke();
        c.globalAlpha = 0.2;
        circle(x, y, i ? 11 : 23);
        c.fill();
        c.globalAlpha = 1;
        c.shadowColor = color;
        c.shadowBlur = 13;
        circle(x, y, i ? 3.5 : 7);
        c.fill();
        c.shadowBlur = 0;
        c.fillStyle = "#fff";
        circle(x, y, i ? 1.6 : 3.5);
        c.fill();
      });
      c.globalAlpha = 1;
    };
    function tick(t: number) {
      if (visible && t - last > 40) {
        draw(t);
        last = t;
      }
      frame = requestAnimationFrame(tick);
    }
    const observer = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    observer.observe(canvas);
    if (!reduce) frame = requestAnimationFrame(tick);
    canvas.onpointerdown = (e) => {
      drag = true;
      start = e.clientX;
      offset = yaw;
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove = (e) => {
      if (drag) {
        yaw = offset - (e.clientX - start) * 0.38;
        draw(0);
      }
    };
    canvas.onlostpointercapture = () => {
      drag = false;
    };
    canvas.onkeydown = (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        yaw += e.key === "ArrowRight" ? 12 : -12;
        draw(0);
      }
    };
    return () => {
      disposed = true;
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [theme]);
  return (
    <canvas
      tabIndex={0}
      aria-label="Illustrative payment network. Drag or use arrow keys to rotate."
      ref={ref}
    />
  );
}
