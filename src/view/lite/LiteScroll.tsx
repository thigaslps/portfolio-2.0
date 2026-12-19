"use client";

import "lenis/dist/lenis.css";
import Lenis from "lenis";
import { useEffect } from "react";
import { CAP_MEASURE, MIN_FPS, capFps } from "@/lib/frameRate";
import { ScrollTrigger, gsap, prefersReducedMotion } from "@/lib/gsap";
import { publishLiteScroll } from "./liteScroll";

/** O teto de quadros agora, como no script da 3D; `null` quando a medida não vale. */
function measureCap(isGone: () => boolean): Promise<number | null> {
  return new Promise((resolve) => {
    const intervals: number[] = [];
    let first = 0;
    let last = 0;
    const tick = (now: number) => {
      if (isGone()) return resolve(null);
      if (first) intervals.push(now - last);
      else first = now;
      last = now;
      if (intervals.length < CAP_MEASURE.frames && now - first < CAP_MEASURE.maxMs) {
        requestAnimationFrame(tick);
        return;
      }
      resolve(intervals.length >= CAP_MEASURE.minFrames ? capFps(intervals) : null);
    };
    requestAnimationFrame(tick);
  });
}

/**
 * Rolagem suave da versão leve com o Lenis, que suaviza a rolagem do próprio navegador (a 3D
 * usa o ScrollSmoother, que move a página inteira com transform: mais caro no celular fraco).
 * Roda e trackpad sempre. No toque, só se o aparelho desenha a 50 quadros ou mais: a leve
 * existe para o celular que não desenha, e lá a rolagem por código andaria aos trancos, enquanto
 * a nativa corre fora do JavaScript. Também cuida dos links `#seção` (com o foco) e do `#` da
 * chegada, que vem da troca de versão.
 */
export default function LiteScroll() {
  useEffect(() => {
    let gone = false;
    let lenis: Lenis | null = null;
    const tick = (time: number) => lenis?.raf(time * 1000);

    const start = (touch: boolean) => {
      lenis = new Lenis({
        lerp: 0.085,
        syncTouch: touch,
        syncTouchLerp: 0.08,
        stopInertiaOnNavigate: true,
      });
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      publishLiteScroll({ lenis, smooth: true });
    };

    if (prefersReducedMotion()) {
      publishLiteScroll({ lenis: null, smooth: false });
    } else if (!window.matchMedia("(pointer: coarse)").matches) {
      start(false);
    } else {
      measureCap(() => gone).then((fps) => {
        if (gone) return;
        if (fps !== null && fps >= MIN_FPS) start(true);
        else publishLiteScroll({ lenis: null, smooth: false });
      });
    }

    const goTo = (target: HTMLElement, immediate = false) => {
      if (lenis) {
        // Pelo menu, o Lenis está parado: o `start()` do menu fechando, depois, cancelaria a ida.
        lenis.start();
        lenis.scrollTo(target, { immediate, force: true, duration: 1.2 });
      } else target.scrollIntoView({ block: "start" });
      target.focus({ preventScroll: true });
      history.replaceState(null, "", `#${target.id}`);
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
      const id = anchor?.getAttribute("href")?.slice(1);
      const target = id ? document.getElementById(id) : null;
      if (!target) return;
      event.preventDefault();
      goTo(target);
    };
    document.addEventListener("click", onClick);

    // O navegador já pulou para o `#`; as fontes mudam a altura do que vem antes.
    const arrival = document.getElementById(window.location.hash.slice(1));
    if (arrival) document.fonts.ready.then(() => !gone && goTo(arrival, true));

    return () => {
      gone = true;
      document.removeEventListener("click", onClick);
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      lenis?.destroy();
      publishLiteScroll(null);
    };
  }, []);

  return null;
}
