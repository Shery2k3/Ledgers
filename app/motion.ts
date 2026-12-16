import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
gsap.registerPlugin(useGSAP, ScrollTrigger);
export function useLedgerMotion(tab: number, ready: string, modal: string) {
  useGSAP(
    () => {
      if (ready) return;
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("main .heading, main > .grid, .reports,.activityPanel", {
          opacity: 0,
          y: 8,
          duration: 0.24,
          stagger: 0.045,
          ease: "power2.out",
          clearProps: "transform,opacity",
        });
        const art = document.querySelector(".hero>svg");
        if (art)
          gsap.fromTo(
            art,
            { scale: 0.94, opacity: 1 },
            {
              scale: 1.08,
              opacity: 0.2,
              scrollTrigger: {
                trigger: art.closest(".hero"),
                start: "top 18%",
                end: "bottom top",
                scrub: true,
              },
            },
          );
        const stack = gsap.utils.toArray<HTMLElement>(".overviewSide>.card");
        if (stack.length > 1 && window.innerWidth < 841)
          gsap.to(stack[0], {
            y: 12,
            scale: 0.98,
            scrollTrigger: {
              trigger: stack[1],
              start: "top 90%",
              end: "top 52%",
              scrub: true,
            },
          });
      });
      return () => media.revert();
    },
    { dependencies: [tab, ready], revertOnUpdate: true },
  );
  useGSAP(
    () => {
      if (!modal) return;
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("dialog", {
          opacity: 0,
          y: 18,
          duration: 0.19,
          ease: "power2.out",
          clearProps: "opacity,transform",
        });
      });
      return () => media.revert();
    },
    { dependencies: [modal], revertOnUpdate: true },
  );
}
