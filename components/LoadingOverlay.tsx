"use client";

const SUN_TICKS = Array.from({ length: 12 }, (_, i) => i * 30);

export function LoadingOverlay({
  label = "Đang tải gia phả...",
  visible = true,
}: {
  label?: string;
  visible?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={!visible}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--gb-bg0)]/72 backdrop-blur-md transition-opacity duration-400 ease-out ${
        visible ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
    >
      <div
        className={`flex flex-col items-center transition-transform duration-400 ease-out ${
          visible ? "scale-100" : "scale-95"
        }`}
      >
        {/* Hào quang ánh kim Đông Sơn dịu nhẹ + Chim Lạc bay lượn */}
        <div className="relative flex h-28 w-40 items-center justify-center">
          {/* Vầng sáng mờ ấm phía sau */}
          <div
            className="pointer-events-none absolute h-24 w-24 rounded-full opacity-30 blur-xl"
            style={{
              background:
                "radial-gradient(circle, var(--gb-yellow-line) 0%, transparent 72%)",
            }}
          />

          {/* Vòng ánh kim mảnh kiểu mặt trời Trống Đồng */}
          <svg
            viewBox="0 0 120 120"
            className="animate-drum-spin pointer-events-none absolute h-28 w-28 opacity-55"
            fill="none"
          >
            <defs>
              <linearGradient
                id="gb-gold-ring"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="var(--gb-yellow-line)" stopOpacity="0.85" />
                <stop offset="50%" stopColor="var(--gb-red)" stopOpacity="0.25" />
                <stop offset="100%" stopColor="var(--gb-yellow-line)" stopOpacity="0.85" />
              </linearGradient>
            </defs>

            <circle
              cx="60"
              cy="60"
              r="49"
              stroke="url(#gb-gold-ring)"
              strokeWidth="1"
            />
            <circle
              cx="60"
              cy="60"
              r="42"
              stroke="var(--gb-yellow-line)"
              strokeWidth="0.6"
              strokeOpacity="0.35"
            />

            {SUN_TICKS.map((deg) => (
              <line
                key={deg}
                x1="60"
                y1="7"
                x2="60"
                y2={deg % 90 === 0 ? "13" : "10.5"}
                stroke="var(--gb-yellow-line)"
                strokeWidth={deg % 90 === 0 ? "1.4" : "0.9"}
                strokeLinecap="round"
                strokeOpacity={deg % 90 === 0 ? "0.8" : "0.45"}
                transform={`rotate(${deg} 60 60)`}
              />
            ))}
          </svg>

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/chim-lac.png"
            alt="Chim Lạc"
            className="animate-chim-lac relative z-10 h-16 w-auto object-contain select-none"
            draggable={false}
          />
        </div>

        {/* Thanh tiến trình ánh kim mượt */}
        <div className="mt-2 h-1 w-28 overflow-hidden rounded-full bg-[var(--gb-bg2)]/80">
          <div className="animate-shimmer h-full w-1/2 rounded-full bg-gradient-to-r from-[var(--gb-yellow-line)] via-[var(--gb-red)] to-[var(--gb-yellow-line)]" />
        </div>

        <p className="mt-2 text-[11px] font-semibold tracking-wider text-[var(--gb-fg-muted)] uppercase">
          {label}
        </p>
      </div>
    </div>
  );
}
