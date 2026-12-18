"use client";

import { useState } from "react";
import type { Person } from "@/lib/turso";

export function PersonAvatar({
  person,
  size,
  className = "",
  showStatus = true,
}: {
  person: Person;
  size: number;
  className?: string;
  showStatus?: boolean;
}) {
  const [imgError, setImgError] = useState(false);
  const showImage = Boolean(person.avatar && !imgError);
  const isDeceased = Boolean(person.death_lunar);

  return (
    <div
      style={{ width: size, height: size }}
      className="relative inline-flex shrink-0"
    >
      <div
        className={`flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[var(--gb-bg2)] transition-colors duration-300 ${
          isDeceased ? "grayscale-[45%]" : ""
        } ${className}`}
      >
        {showImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={person.avatar!}
            alt={person.full_name}
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
            draggable={false}
          />
        ) : (
          <svg
            viewBox="0 0 24 24"
            style={{ width: size * 0.58, height: size * 0.58 }}
            className={
              person.gender === "M"
                ? "fill-[var(--gb-blue)] opacity-75"
                : "fill-[var(--gb-purple)] opacity-75"
            }
          >
            <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v1.2c0 .7.5 1.2 1.2 1.2h16.8c.7 0 1.2-.5 1.2-1.2v-1.2c0-3.2-6.4-4.8-9.6-4.8z" />
          </svg>
        )}
      </div>

      {/* Dấu tích trạng thái: xanh Gruvbox (còn sống) / xám trầm (đã mất) */}
      {showStatus && (
        <span
          title={isDeceased ? "Đã mất" : "Còn sống"}
          className={`absolute right-0 bottom-0 flex h-[18px] w-[18px] items-center justify-center rounded-full ring-2 ring-[var(--gb-surface)] shadow-xs transition-colors duration-300 ${
            isDeceased
              ? "bg-[var(--gb-fg-muted)] text-[var(--gb-bg0)]"
              : "bg-[var(--gb-green)] text-[var(--gb-bg0)]"
          }`}
        >
          {isDeceased ? (
            <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" fill="none">
              <path
                d="M3 6h6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" fill="none">
              <path
                d="M2.5 6.2L5 8.6L9.5 3.6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </span>
      )}
    </div>
  );
}
