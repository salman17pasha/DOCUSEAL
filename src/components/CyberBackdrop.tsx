import React, { useEffect, useState } from 'react';

interface CyberBackdropProps {
  subtle?: boolean;
}

export const CyberBackdrop: React.FC<CyberBackdropProps> = ({ subtle = false }) => {
  const [motionOffset, setMotionOffset] = useState({ x: 0, y: 0, scrollY: 0 });

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let frame = 0;
    let targetX = 0;
    let targetY = 0;
    let targetScroll = window.scrollY * 0.06;

    const commit = () => {
      frame = 0;
      setMotionOffset({ x: targetX, y: targetY, scrollY: targetScroll });
    };

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(commit);
    };

    const handlePointer = (e: PointerEvent) => {
      targetX = (e.clientX / window.innerWidth - 0.5) * 24;
      targetY = (e.clientY / window.innerHeight - 0.5) * 16;
      schedule();
    };

    const handleScroll = () => {
      targetScroll = Math.min(window.scrollY * 0.08, 120);
      schedule();
    };

    window.addEventListener('pointermove', handlePointer, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointer);
      window.removeEventListener('scroll', handleScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <>
      {/* Day Mode: Warm Beige (#F5EFE6 / #EDE3D2 / #E6D8C3) shaded smoothly into rich Forest Green (#14532D / #166534 / #0F3D24) */}
      <div
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden dark:hidden"
        aria-hidden="true"
        style={{
          background:
            'linear-gradient(148deg, #F5EFE6 0%, #EDE3D2 42%, #E6D8C3 66%, rgba(20, 83, 45, 0.22) 100%)',
        }}
      >
        <div
          className="absolute -left-24 -top-24 h-[520px] w-[520px] rounded-full opacity-55 blur-[130px]"
          style={{
            background: 'radial-gradient(circle, rgba(22, 101, 52, 0.22) 0%, transparent 72%)',
          }}
        />
        <div
          className="absolute -bottom-32 right-[-6%] h-[580px] w-[580px] rounded-full opacity-65 blur-[140px]"
          style={{
            background: 'radial-gradient(circle, rgba(15, 61, 36, 0.28) 0%, transparent 72%)',
          }}
        />
        <div
          className="absolute right-[18%] top-[18%] h-[360px] w-[360px] rounded-full opacity-50 blur-[120px]"
          style={{
            background: 'radial-gradient(circle, rgba(230, 216, 195, 0.85) 0%, transparent 72%)',
          }}
        />
      </div>

      {/* Night Mode: Jet Black (#030305) + Royal Amethyst + Electric Cyan backdrop */}
      <div
        className="pointer-events-none fixed inset-0 z-0 hidden overflow-hidden bg-[#030305] dark:block"
        aria-hidden="true"
      >
        <div
          className="absolute -top-48 left-[14%] h-[560px] w-[560px] rounded-full opacity-35 blur-[150px]"
          style={{
            background: 'radial-gradient(circle, rgba(139,92,246,0.55) 0%, transparent 72%)',
          }}
        />
        <div
          className="absolute right-[-6%] top-[10%] h-[460px] w-[460px] rounded-full opacity-25 blur-[140px]"
          style={{
            background: 'radial-gradient(circle, rgba(0,240,255,0.48) 0%, transparent 70%)',
          }}
        />
        <div
          className="absolute bottom-[-14%] left-[-4%] h-[420px] w-[420px] rounded-full opacity-20 blur-[140px]"
          style={{
            background: 'radial-gradient(circle, rgba(168,85,247,0.45) 0%, transparent 72%)',
          }}
        />

        <svg
          viewBox="0 0 1440 900"
          fill="none"
          preserveAspectRatio="none"
          className={`h-full w-full transition-transform duration-500 ease-out ${
            subtle ? 'opacity-45' : 'opacity-85'
          }`}
          style={{
            transform: `translate3d(${motionOffset.x * 0.45}px, ${
              motionOffset.y * 0.45 - motionOffset.scrollY * 0.45
            }px, 0)`,
          }}
        >
          <defs>
            <pattern id="cyber-grid" width="44" height="44" patternUnits="userSpaceOnUse">
              <path
                d="M 44 0 L 0 0 0 44"
                stroke="rgba(139, 92, 246, 0.1)"
                strokeWidth="0.7"
              />
            </pattern>
            <linearGradient id="ribbon-amethyst" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.06" />
              <stop offset="45%" stopColor="#A855F7" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#00F0FF" stopOpacity="0.2" />
            </linearGradient>
            <linearGradient id="ribbon-cyan" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#00F0FF" stopOpacity="0.24" />
              <stop offset="50%" stopColor="#8B5CF6" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#030305" stopOpacity="0" />
            </linearGradient>
          </defs>

          <rect width="1440" height="900" fill="url(#cyber-grid)" />

          <path
            className="ds-animate-ribbon"
            d="M-120 220 C 210 90, 480 390, 860 220 C 1140 95, 1320 250, 1560 155 L 1560 365 C 1300 450, 1080 280, 810 405 C 450 565, 200 285, -120 400 Z"
            fill="url(#ribbon-amethyst)"
          />

          <path
            className="ds-animate-ribbon-slow"
            d="M-100 660 C 240 530, 520 770, 890 615 C 1170 500, 1340 620, 1540 540 L 1540 760 C 1270 845, 1060 680, 820 785 C 480 930, 210 700, -100 810 Z"
            fill="url(#ribbon-cyan)"
          />
        </svg>
      </div>
    </>
  );
};
