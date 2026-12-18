"use client";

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
        {/* Vòng hào quang Trống Đồng xoay chậm + Chim Lạc bay lượn tự do không khung */}
        <div className="relative flex h-40 w-60 items-center justify-center">
          <svg
            viewBox="0 0 160 160"
            className="animate-drum-spin pointer-events-none absolute h-40 w-40 opacity-35"
            fill="none"
          >
            <circle
              cx="80"
              cy="80"
              r="72"
              stroke="var(--gb-yellow-line)"
              strokeWidth="1.5"
              strokeDasharray="4 6"
            />
            <circle
              cx="80"
              cy="80"
              r="58"
              stroke="var(--gb-yellow-line)"
              strokeWidth="1"
              strokeDasharray="2 8"
            />
          </svg>

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/chim-lac.png"
            alt="Chim Lạc"
            className="animate-chim-lac relative z-10 h-28 w-auto object-contain select-none"
            draggable={false}
          />
        </div>

        {/* Thanh tiến trình ánh kim mượt */}
        <div className="mt-3 h-1 w-40 overflow-hidden rounded-full bg-[var(--gb-bg2)]/80">
          <div className="animate-shimmer h-full w-1/2 rounded-full bg-gradient-to-r from-[var(--gb-yellow-line)] via-[var(--gb-red)] to-[var(--gb-yellow-line)]" />
        </div>

        <p className="mt-3 text-xs font-semibold tracking-wider text-[var(--gb-fg-muted)] uppercase">
          {label}
        </p>
      </div>
    </div>
  );
}
