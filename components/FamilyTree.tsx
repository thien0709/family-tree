"use client";

import {
  useMemo,
  useState,
  useRef,
  useEffect,
  useCallback,
  useSyncExternalStore,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { flushSync } from "react-dom";
import type { FamilyTreeMeta, Person, Marriage } from "@/lib/turso";
import type { SessionUser } from "@/lib/auth";
import { getRelationLabel } from "@/lib/kinship";
import {
  AVATAR_SIZE,
  NODE_WIDTH,
  RADIUS,
  computeTreeLayout,
} from "@/lib/tree-layout";
import { PersonAvatar } from "@/components/PersonAvatar";
import { LoadingOverlay } from "@/components/LoadingOverlay";
import {
  exportFamilyCsv,
  exportFamilyJson,
  exportFamilyPrintable,
  exportFamilyTreePrintable,
} from "@/lib/export";
import {
  DeleteConfirmModal,
  LoginModal,
  PersonFormModal,
  type PersonFormMode,
} from "@/components/AdminModals";

const MIN_SCALE = 0.15;
const MAX_SCALE = 2.0;

function clampScale(value: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));
}

interface ViewportState {
  x: number;
  y: number;
  scale: number;
}

const CLOSE_FAMILY_RELATIONS = new Set([
  "Bố",
  "Mẹ",
  "Vợ",
  "Chồng",
  "Con trai",
  "Con gái",
  "Ông nội",
  "Bà nội",
  "Ông ngoại",
  "Bà ngoại",
  "Bố chồng",
  "Mẹ chồng",
  "Bố vợ",
  "Mẹ vợ",
]);

const themeListeners = new Set<() => void>();

function subscribeTheme(callback: () => void) {
  themeListeners.add(callback);
  return () => {
    themeListeners.delete(callback);
  };
}

function getThemeSnapshot(): boolean {
  const saved = window.localStorage.getItem("ft-theme");
  if (saved === "dark") return true;
  if (saved === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function getServerThemeSnapshot(): boolean {
  return false;
}

let activeThemeTransitions = 0;

/** Tách riêng nút chuyển Sáng/Tối để khi bấm KHÔNG làm re-render cả cây gia phả hàng trăm node */
function ThemeToggleButton() {
  const isDark = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  const toggleTheme = (e: ReactMouseEvent<HTMLButtonElement>) => {
    const next = !isDark;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const apply = () => {
      window.localStorage.setItem("ft-theme", next ? "dark" : "light");
      document.documentElement.classList.toggle("dark", next);
      themeListeners.forEach((cb) => cb());
    };

    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => {
        ready: Promise<void>;
        finished: Promise<void>;
      };
    };

    const root = document.documentElement;
    activeThemeTransitions += 1;
    root.classList.add("theme-switching");

    const cleanup = () => {
      activeThemeTransitions = Math.max(0, activeThemeTransitions - 1);
      if (activeThemeTransitions === 0) {
        root.classList.remove("theme-switching");
      }
    };

    if (typeof doc.startViewTransition === "function") {
      const vt = doc.startViewTransition(() => {
        flushSync(apply);
      });

      vt.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 460,
              easing: "cubic-bezier(0.4, 0, 0.2, 1)",
              pseudoElement: "::view-transition-new(root)",
            }
          );
        })
        .catch(() => {
          // Bỏ qua nếu người dùng bấm chuyển liên tục làm hủy transition trước đó
        });

      vt.finished.finally(cleanup);
      return;
    }

    // Fallback GPU mượt cho trình duyệt chưa hỗ trợ View Transitions API
    const oldBg =
      getComputedStyle(root).getPropertyValue("--gb-bg0").trim() ||
      (isDark ? "#282828" : "#faf8f3");
    const overlay = document.createElement("div");
    overlay.style.cssText = `position:fixed;inset:0;z-index:99999;pointer-events:none;background:${oldBg};will-change:opacity;`;
    document.body.appendChild(overlay);

    apply();

    const anim = overlay.animate([{ opacity: 0.85 }, { opacity: 0 }], {
      duration: 320,
      easing: "cubic-bezier(0.4, 0, 0.2, 1)",
      fill: "forwards",
    });

    anim.finished
      .catch(() => {})
      .finally(() => {
        overlay.remove();
        cleanup();
      });
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={
        isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"
      }
      title={isDark ? "Gruvbox Sáng" : "Gruvbox Tối"}
      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--gb-border)] bg-[var(--gb-bg1)] text-[var(--gb-yellow)] transition-transform hover:bg-[var(--gb-bg2)] active:scale-95"
    >
      {isDark ? (
        <svg
          key="sun"
          viewBox="0 0 24 24"
          className="animate-theme-icon h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="12" cy="12" r="4" />
          <path
            strokeLinecap="round"
            d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"
          />
        </svg>
      ) : (
        <svg
          key="moon"
          viewBox="0 0 24 24"
          className="animate-theme-icon h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
          />
        </svg>
      )}
    </button>
  );
}

function getRelationPillStyle(relation: string, isFocus: boolean): string {
  if (isFocus) {
    return "bg-[var(--gb-red)] text-[#fbf1c7] border-[var(--gb-red)] font-semibold shadow-sm";
  }
  if (CLOSE_FAMILY_RELATIONS.has(relation)) {
    return "bg-[var(--gb-yellow-soft)] text-[var(--gb-yellow)] border-[var(--gb-yellow)]/35 font-medium";
  }
  return "bg-[var(--gb-surface)] text-[var(--gb-fg-muted)] border-[var(--gb-border)] font-medium";
}

export default function FamilyTree({
  trees,
  initialTreeId,
  people: initialPeople,
  marriages: initialMarriages,
  initialUser = null,
}: {
  trees: FamilyTreeMeta[];
  initialTreeId: number;
  people: Person[];
  marriages: Marriage[];
  initialUser?: SessionUser | null;
}) {
  const [activeTreeId, setActiveTreeId] = useState<number>(initialTreeId);
  const [people, setPeople] = useState<Person[]>(initialPeople);
  const [marriages, setMarriages] = useState<Marriage[]>(initialMarriages);
  const [user, setUser] = useState<SessionUser | null>(initialUser);
  const [showLogin, setShowLogin] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [formMode, setFormMode] = useState<PersonFormMode | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    person: Person;
    childCount: number;
  } | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);

  const [focusId, setFocusId] = useState<number | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [lastDetailId, setLastDetailId] = useState<number | null>(null);
  const [viewport, setViewport] = useState<ViewportState>({
    x: 0,
    y: 0,
    scale: 1,
  });
  const [animateViewport, setAnimateViewport] = useState(false);

  const canvasRef = useRef<HTMLDivElement>(null);
  const pendingCenterRef = useRef(true);
  const isPopupOpenRef = useRef(false);
  const dragging = useRef(false);
  const dragMoved = useRef(false);
  const lastPos = useRef({ x: 0, y: 0 });
  const activePointers = useRef(new Map<number, { x: number; y: number }>());
  const lastPinch = useRef<{
    dist: number;
    midX: number;
    midY: number;
  } | null>(null);

  const refreshData = useCallback(
    async (options?: {
      treeId?: number;
      showOverlay?: boolean;
      recenter?: boolean;
    }) => {
      const tid = options?.treeId ?? activeTreeId;
      const showOverlay = options?.showOverlay ?? false;
      const start = Date.now();
      if (showOverlay) setIsSyncing(true);
      try {
        const res = await fetch(`/api/people?tree_id=${tid}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          people: Person[];
          marriages: Marriage[];
        };
        if (options?.recenter) {
          pendingCenterRef.current = true;
        }
        setPeople(data.people);
        setMarriages(data.marriages);
      } finally {
        if (showOverlay) {
          const elapsed = Date.now() - start;
          if (elapsed < 400) {
            await new Promise((r) => setTimeout(r, 400 - elapsed));
          }
          setIsSyncing(false);
        }
      }
    },
    [activeTreeId]
  );

  const handleSwitchTree = useCallback(
    async (tree: FamilyTreeMeta) => {
      if (tree.id === activeTreeId) return;
      setActiveTreeId(tree.id);
      setFocusId(null);
      setDetailId(null);
      setLastDetailId(null);
      setFormMode(null);
      setDeleteTarget(null);
      setShowExportMenu(false);
      window.history.replaceState(null, "", `/?tree=${tree.slug}`);
      await refreshData({ treeId: tree.id, showOverlay: true, recenter: true });
    },
    [activeTreeId, refreshData]
  );

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setFormMode(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const { person } = deleteTarget;

    setDeletingId(person.id);
    try {
      const res = await fetch(`/api/people/${person.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        alert(data.error || "Không thể xóa thành viên.");
        return;
      }
      setDeleteTarget(null);
      if (detailId === person.id) setDetailId(null);
      if (focusId === person.id) setFocusId(null);
      await refreshData();
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleMarriageStatus = async (marriage: Marriage) => {
    const nextStatus = marriage.status === "divorced" ? "married" : "divorced";
    const res = await fetch(`/api/marriages/${marriage.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      alert(data.error || "Không thể cập nhật tình trạng hôn nhân.");
      return;
    }
    await refreshData();
  };

  const peopleMap = useMemo(
    () => new Map(people.map((p) => [p.id, p])),
    [people]
  );

  // Tính toán layout cây (pure function trong lib/tree-layout.ts)
  const { nodes, branchPaths, marriageLines, width, height } = useMemo(
    () => computeTreeLayout(people, marriages, peopleMap),
    [people, marriages, peopleMap]
  );

  // Pre-compute chỉ số phụ O(1) thay vì lọc lại trong vòng render
  const { spouseCountMap, childCountMap, marriedInSet } = useMemo(() => {
    const spouseCounts = new Map<number, number>();
    const childCounts = new Map<number, number>();
    const marriedIn = new Set<number>();

    const hasParents = (p: Person) =>
      Boolean(
        (p.father_id && peopleMap.has(p.father_id)) ||
          (p.mother_id && peopleMap.has(p.mother_id))
      );

    for (const m of marriages) {
      if (peopleMap.has(m.husband_id) && peopleMap.has(m.wife_id)) {
        spouseCounts.set(m.husband_id, (spouseCounts.get(m.husband_id) ?? 0) + 1);
        spouseCounts.set(m.wife_id, (spouseCounts.get(m.wife_id) ?? 0) + 1);
      }
    }

    for (const p of people) {
      if (p.father_id) {
        childCounts.set(p.father_id, (childCounts.get(p.father_id) ?? 0) + 1);
      }
      if (p.mother_id) {
        childCounts.set(p.mother_id, (childCounts.get(p.mother_id) ?? 0) + 1);
      }

      if (!hasParents(p)) {
        const isInLaw = marriages.some((m) => {
          const spId =
            m.husband_id === p.id
              ? m.wife_id
              : m.wife_id === p.id
                ? m.husband_id
                : null;
          if (!spId) return false;
          const sp = peopleMap.get(spId);
          return Boolean(sp && (hasParents(sp) || m.wife_id === p.id));
        });
        if (isInLaw) marriedIn.add(p.id);
      }
    }

    return {
      spouseCountMap: spouseCounts,
      childCountMap: childCounts,
      marriedInSet: marriedIn,
    };
  }, [people, marriages, peopleMap]);

  const focusPerson = focusId ? peopleMap.get(focusId) ?? null : null;

  // Pre-compute toàn bộ nhãn xưng hô khi focusPerson thay đổi
  const relationMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of people) {
      map.set(p.id, getRelationLabel(p, focusPerson, peopleMap, marriages));
    }
    return map;
  }, [people, focusPerson, peopleMap, marriages]);

  const centerTree = useCallback(
    (options?: { scale?: number; animate?: boolean }) => {
      const container = canvasRef.current;
      if (!container) {
        setViewport({ x: 0, y: 0, scale: options?.scale ?? 1 });
        return;
      }

      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const isMobile = rect.width < 640;
      const sidePanelOffset = !isMobile && isPopupOpenRef.current ? 400 : 0;
      const availW = Math.max(200, rect.width - sidePanelOffset);
      const availH = isMobile ? Math.max(200, rect.height - 72) : rect.height;

      const padX = isMobile ? 28 : 56;
      const padY = isMobile ? 32 : 48;

      const fitScaleRaw = Math.min(
        (availW - padX) / Math.max(width, 1),
        (availH - padY) / Math.max(height, 1)
      );

      // Tự động co vừa khít cây vào khung nhìn (tối đa 100%, trên mobile giữ tối thiểu 35% để dễ chạm)
      const minAutoScale = isMobile ? 0.35 : 0.18;
      const nextScale =
        options?.scale !== undefined
          ? clampScale(options.scale)
          : clampScale(
              Math.min(1, Math.max(minAutoScale, +fitScaleRaw.toFixed(3)))
            );

      const scaledW = width * nextScale;
      const scaledH = height * nextScale;

      let nextX: number;
      if (scaledW <= availW - 16) {
        nextX = Math.round((availW - scaledW) / 2);
      } else {
        // Cây rộng hơn khung nhìn -> căn đúng vào giữa thế hệ gốc (Cụ tổ) thay vì giữa khoảng trống
        const minGen = nodes.reduce(
          (min, n) => Math.min(min, n.person.generation),
          Infinity
        );
        const rootNodes = nodes.filter((n) => n.person.generation === minGen);
        const anchorX =
          rootNodes.length > 0
            ? rootNodes.reduce((sum, n) => sum + n.x, 0) / rootNodes.length
            : width / 2;
        nextX = Math.round(availW / 2 - anchorX * nextScale);
      }

      const nextY =
        scaledH <= availH - 16
          ? Math.round((availH - scaledH) / 2)
          : Math.round(padY / 2);

      setAnimateViewport(options?.animate ?? false);
      setViewport({ x: nextX, y: nextY, scale: nextScale });
    },
    [width, height, nodes]
  );

  // Phóng to / thu nhỏ xoay quanh đúng tâm khung nhìn (thay vì lệch về góc trên-trái 0,0)
  const zoomToScale = useCallback((target: number | ((prev: number) => number)) => {
    const container = canvasRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const sidePanelOffset =
      rect.width >= 640 && isPopupOpenRef.current ? 400 : 0;
    const centerX = (rect.width - sidePanelOffset) / 2;
    const centerY = rect.height / 2;

    setAnimateViewport(true);
    setViewport((prev) => {
      const rawNext =
        typeof target === "function" ? target(prev.scale) : target;
      const nextScale = clampScale(+rawNext.toFixed(3));
      if (nextScale === prev.scale) return prev;
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: centerX - (centerX - prev.x) * ratio,
        y: centerY - (centerY - prev.y) * ratio,
      };
    });
  }, []);

  // Chỉ tự động căn giữa lần đầu tải trang hoặc khi chuyển tab Bên Nội / Bên Ngoại
  useEffect(() => {
    if (pendingCenterRef.current) {
      pendingCenterRef.current = false;
      centerTree({ animate: false });
    }
  }, [centerTree, people]);

  // Cuộn chuột / pinch trackpad với { passive: false } để zoom chính xác theo vị trí con trỏ
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest("aside")) return;

      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      let delta = e.deltaY;
      if (e.deltaMode === 1) delta *= 24;
      else if (e.deltaMode === 2) delta *= 240;
      delta = Math.max(-120, Math.min(120, delta));

      const factor = Math.exp(-delta * (e.ctrlKey ? 0.008 : 0.0022));

      setAnimateViewport(false);
      setViewport((prev) => {
        const nextScale = clampScale(+(prev.scale * factor).toFixed(4));
        if (nextScale === prev.scale) return prev;
        const ratio = nextScale / prev.scale;
        return {
          scale: nextScale,
          x: cursorX - (cursorX - prev.x) * ratio,
          y: cursorY - (cursorY - prev.y) * ratio,
        };
      });
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsInitialLoading(false);
    }, 550);
    return () => window.clearTimeout(timer);
  }, []);

  const openPerson = useCallback((id: number) => {
    setFocusId(id);
    setDetailId(id);
    setLastDetailId(id);
  }, []);

  const activeDetailId = detailId ?? lastDetailId;
  const detailPerson = activeDetailId
    ? peopleMap.get(activeDetailId) ?? null
    : null;
  const isPopupOpen = detailId !== null && detailPerson !== null;

  useEffect(() => {
    isPopupOpenRef.current = isPopupOpen;
  }, [isPopupOpen]);

  const detailRelatives = useMemo(() => {
    if (!detailPerson) return null;
    const father = detailPerson.father_id
      ? peopleMap.get(detailPerson.father_id) ?? null
      : null;
    const mother = detailPerson.mother_id
      ? peopleMap.get(detailPerson.mother_id) ?? null
      : null;
    const spouseEntries = marriages
      .filter(
        (m) => m.husband_id === detailPerson.id || m.wife_id === detailPerson.id
      )
      .sort((a, b) => a.marriage_order - b.marriage_order || a.id - b.id)
      .map((m) => {
        const sp = peopleMap.get(
          m.husband_id === detailPerson.id ? m.wife_id : m.husband_id
        );
        return sp ? { spouse: sp, marriage: m } : null;
      })
      .filter(
        (item): item is { spouse: Person; marriage: Marriage } => item !== null
      );
    const children = people
      .filter(
        (p) => p.father_id === detailPerson.id || p.mother_id === detailPerson.id
      )
      .sort((a, b) => a.birth_order - b.birth_order || a.id - b.id);

    return {
      father,
      mother,
      spouses: spouseEntries.map((e) => e.spouse),
      spouseEntries,
      children,
    };
  }, [detailPerson, people, marriages, peopleMap]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--gb-bg0)] text-[var(--gb-fg)] select-none">
      {/* Thanh tiêu đề Gruvbox (gọn gàng trên cả mobile và desktop) */}
      <header className="z-20 flex items-center justify-between gap-2 border-b border-[var(--gb-border)] bg-[var(--gb-surface)]/92 px-3 py-2.5 shadow-xs backdrop-blur-md sm:px-5 sm:py-3">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--gb-red)] to-[var(--gb-yellow-line)] text-sm font-bold text-[#fbf1c7] shadow-sm">
            GP
          </div>
          <div className="min-w-0">
            <h1 className="hidden truncate whitespace-nowrap text-sm font-bold tracking-tight text-[var(--gb-fg)] sm:block sm:text-base">
              Gia Phả Dòng Họ
            </h1>
            <p className="hidden text-[11px] text-[var(--gb-fg-muted)] lg:block">
              Bấm vào thành viên để xem thông tin và đổi xưng hô
            </p>
          </div>

          {/* 2 Tab chuyển nhanh Bên Nội / Bên Ngoại */}
          {trees.length > 1 && (
            <div className="flex items-center rounded-xl border border-[var(--gb-border)] bg-[var(--gb-bg1)] p-0.5">
              {trees.map((tree) => {
                const isActive = tree.id === activeTreeId;
                return (
                  <button
                    key={tree.id}
                    type="button"
                    onClick={() => handleSwitchTree(tree)}
                    className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-all duration-200 sm:px-3 ${
                      isActive
                        ? "bg-[var(--gb-surface)] text-[var(--gb-fg)] shadow-xs"
                        : "text-[var(--gb-fg-muted)] hover:text-[var(--gb-fg)]"
                    }`}
                  >
                    {tree.name}
                  </button>
                );
              })}
            </div>
          )}

          {focusPerson && (
            <div
              key={focusPerson.id}
              className="animate-relation-pop ml-2 hidden items-center gap-2 rounded-full border border-[var(--gb-red)]/30 bg-[var(--gb-red-soft)] px-3 py-1 text-xs text-[var(--gb-red)] lg:flex"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--gb-red)]" />
              <span>
                Góc nhìn:{" "}
                <strong className="font-semibold">
                  {focusPerson.full_name}
                </strong>
              </span>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Cụm Zoom & Căn giữa (Desktop trên header; Mobile nằm nổi ở đáy) */}
          <div className="hidden items-center gap-1 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-bg1)] p-1 text-[var(--gb-fg2)] md:flex">
            <button
              onClick={() => zoomToScale((s) => s / 1.2)}
              aria-label="Thu nhỏ"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-base font-medium transition-colors hover:bg-[var(--gb-surface)]"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => zoomToScale(1)}
              title="Đặt lại tỉ lệ 100%"
              className="w-11 rounded-md py-1 text-center text-xs font-semibold tabular-nums text-[var(--gb-fg-muted)] transition-colors hover:bg-[var(--gb-surface)] hover:text-[var(--gb-fg)]"
            >
              {Math.round(viewport.scale * 100)}%
            </button>
            <button
              onClick={() => zoomToScale((s) => s * 1.2)}
              aria-label="Phóng to"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-base font-medium transition-colors hover:bg-[var(--gb-surface)]"
            >
              +
            </button>
            <div className="mx-0.5 h-4 w-px bg-[var(--gb-border)]" />
            <button
              onClick={() => centerTree({ animate: true })}
              title="Thu vừa khít và căn giữa toàn bộ gia phả"
              className="rounded-lg px-2 py-1 text-xs font-medium transition-colors hover:bg-[var(--gb-surface)]"
            >
              Căn giữa
            </button>
          </div>

          {/* Nút Xuất file (Excel/Google Sheets CSV, JSON, In/PDF) */}
          {people.length > 0 && (
            <div className="relative">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowExportMenu((v) => !v);
                }}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-bg1)] px-3 text-xs font-semibold text-[var(--gb-fg2)] transition-colors hover:bg-[var(--gb-bg2)]"
              >
                <span>Xuất</span>
                <span className="text-[10px] opacity-70">▾</span>
              </button>

              {showExportMenu && (
                <>
                  <div
                    onClick={() => setShowExportMenu(false)}
                    className="fixed inset-0 z-30"
                  />
                  <div className="animate-content-in absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-1.5 shadow-xl">
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        exportFamilyCsv(people, marriages);
                      }}
                      className="flex w-full flex-col rounded-lg px-3 py-2 text-left transition-colors hover:bg-[var(--gb-bg1)]"
                    >
                      <span className="text-xs font-semibold text-[var(--gb-fg)]">
                        Excel / Google Sheets (.csv)
                      </span>
                      <span className="text-[10px] text-[var(--gb-fg-muted)]">
                        Bảng đầy đủ có tên Bố, Mẹ, Vợ/Chồng
                      </span>
                    </button>
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        exportFamilyTreePrintable(people, marriages);
                      }}
                      className="flex w-full flex-col rounded-lg px-3 py-2 text-left transition-colors hover:bg-[var(--gb-bg1)]"
                    >
                      <span className="text-xs font-semibold text-[var(--gb-fg)]">
                        PDF — Sơ đồ cây gia phả
                      </span>
                      <span className="text-[10px] text-[var(--gb-fg-muted)]">
                        Vẽ toàn bộ nhánh & mối liên hệ (khổ ngang)
                      </span>
                    </button>
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        exportFamilyPrintable(people, marriages);
                      }}
                      className="flex w-full flex-col rounded-lg px-3 py-2 text-left transition-colors hover:bg-[var(--gb-bg1)]"
                    >
                      <span className="text-xs font-semibold text-[var(--gb-fg)]">
                        PDF — Bảng danh sách theo đời
                      </span>
                      <span className="text-[10px] text-[var(--gb-fg-muted)]">
                        Phân bảng chi tiết từng đời, có ghi chú
                      </span>
                    </button>
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        exportFamilyJson(people, marriages);
                      }}
                      className="flex w-full flex-col rounded-lg px-3 py-2 text-left transition-colors hover:bg-[var(--gb-bg1)]"
                    >
                      <span className="text-xs font-semibold text-[var(--gb-fg)]">
                        Dữ liệu sao lưu (.json)
                      </span>
                      <span className="text-[10px] text-[var(--gb-fg-muted)]">
                        Toàn bộ cấu trúc people & marriages
                      </span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Nút chuyển đổi Sáng / Tối (tách component riêng + GPU View Transition) */}
          <ThemeToggleButton />

          {/* Nút Đăng nhập / Đăng xuất */}
          {user ? (
            <button
              onClick={handleLogout}
              title={`Đăng xuất (${user.full_name})`}
              className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-bg1)] px-3 py-2 text-xs font-semibold text-[var(--gb-fg2)] transition-colors hover:bg-[var(--gb-bg2)]"
            >
              Thoát
            </button>
          ) : (
            <button
              onClick={() => setShowLogin(true)}
              className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3 py-2 text-xs font-semibold text-[var(--gb-fg)] transition-colors hover:bg-[var(--gb-bg1)]"
            >
              Đăng nhập
            </button>
          )}
        </div>
      </header>

      {/* Vùng vẽ cây (hỗ trợ kéo cảm ứng 1 ngón & pinch-to-zoom 2 ngón mượt trên điện thoại) */}
      <div
        ref={canvasRef}
        className="tree-canvas-bg relative flex-1 touch-none cursor-grab overflow-hidden active:cursor-grabbing"
        onPointerDown={(e) => {
          activePointers.current.set(e.pointerId, {
            x: e.clientX,
            y: e.clientY,
          });
          setAnimateViewport(false);
          if (activePointers.current.size === 1) {
            dragging.current = true;
            dragMoved.current = false;
            lastPos.current = { x: e.clientX, y: e.clientY };
            lastPinch.current = null;
          } else if (activePointers.current.size === 2) {
            dragging.current = false;
            dragMoved.current = true;
            const pts = [...activePointers.current.values()];
            lastPinch.current = {
              dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
              midX: (pts[0].x + pts[1].x) / 2,
              midY: (pts[0].y + pts[1].y) / 2,
            };
          }
        }}
        onPointerMove={(e) => {
          if (!activePointers.current.has(e.pointerId)) return;
          activePointers.current.set(e.pointerId, {
            x: e.clientX,
            y: e.clientY,
          });

          if (activePointers.current.size === 2) {
            const pts = [...activePointers.current.values()];
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            const midX = (pts[0].x + pts[1].x) / 2;
            const midY = (pts[0].y + pts[1].y) / 2;

            if (
              lastPinch.current &&
              lastPinch.current.dist > 0 &&
              canvasRef.current
            ) {
              const rect = canvasRef.current.getBoundingClientRect();
              const prevLocalX = lastPinch.current.midX - rect.left;
              const prevLocalY = lastPinch.current.midY - rect.top;
              const currLocalX = midX - rect.left;
              const currLocalY = midY - rect.top;
              const scaleFactor = dist / lastPinch.current.dist;

              setViewport((prev) => {
                const nextScale = clampScale(
                  +(prev.scale * scaleFactor).toFixed(4)
                );
                const ratio = nextScale / prev.scale;
                return {
                  scale: nextScale,
                  x: currLocalX - (prevLocalX - prev.x) * ratio,
                  y: currLocalY - (prevLocalY - prev.y) * ratio,
                };
              });
            }
            lastPinch.current = { dist, midX, midY };
            return;
          }

          if (!dragging.current) return;
          const dx = e.clientX - lastPos.current.x;
          const dy = e.clientY - lastPos.current.y;
          if (!dragMoved.current && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
            dragMoved.current = true;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Bỏ qua nếu pointer không thể capture
            }
          }
          lastPos.current = { x: e.clientX, y: e.clientY };
          setViewport((prev) => ({
            ...prev,
            x: prev.x + dx,
            y: prev.y + dy,
          }));
        }}
        onPointerUp={(e) => {
          activePointers.current.delete(e.pointerId);
          if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
              // Bỏ qua
            }
          }
          if (activePointers.current.size < 2) {
            lastPinch.current = null;
          }
          if (activePointers.current.size === 1) {
            const remaining = [...activePointers.current.values()][0];
            lastPos.current = { x: remaining.x, y: remaining.y };
            dragging.current = true;
          } else {
            dragging.current = false;
          }
        }}
        onPointerCancel={(e) => {
          activePointers.current.delete(e.pointerId);
          lastPinch.current = null;
          dragging.current = false;
        }}
        onClick={() => {
          if (!dragMoved.current) {
            setDetailId(null);
            setFocusId(null);
          }
        }}
      >
        {people.length === 0 ? (
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="flex h-full w-full flex-col items-center justify-center p-6 text-center"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/chim-lac.png"
              alt="Chim Lạc"
              className="h-24 w-auto object-contain opacity-85"
              draggable={false}
            />
            <h2 className="mt-4 text-lg font-bold text-[var(--gb-fg)]">
              Chưa có thành viên nào trong gia phả
            </h2>
            <p className="mt-1 max-w-sm text-xs text-[var(--gb-fg-muted)]">
              Bắt đầu bằng cách thêm cụ tổ đời thứ 1, sau đó bạn có thể bấm dấu{" "}
              <strong>+</strong> trực tiếp trên cây để thêm vợ/chồng và con cháu.
            </p>
            {user ? (
              <button
                onClick={() => setFormMode({ type: "create" })}
                className="mt-5 rounded-xl bg-[var(--gb-red)] px-5 py-2.5 text-sm font-semibold text-[#fbf1c7] shadow-md transition-colors hover:bg-[var(--gb-red-hover)]"
              >
                + Thêm cụ tổ (Đời 1)
              </button>
            ) : (
              <button
                onClick={() => setShowLogin(true)}
                className="mt-5 rounded-xl bg-[var(--gb-red)] px-5 py-2.5 text-sm font-semibold text-[#fbf1c7] shadow-md transition-colors hover:bg-[var(--gb-red-hover)]"
              >
                Đăng nhập để bắt đầu tạo gia phả
              </button>
            )}
          </div>
        ) : (
          <div
            className={`origin-top-left will-change-transform ${
              animateViewport
                ? "transition-transform duration-280 ease-[cubic-bezier(0.22,1,0.36,1)]"
                : "transition-none"
            }`}
            style={{
              width,
              height,
              transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.scale})`,
            }}
          >
          {/* Lớp 1: Đường nối bo góc & đường hôn nhân */}
          <svg
            width={width}
            height={height}
            className="pointer-events-none absolute inset-0"
          >
            {branchPaths.map((d, i) => (
              <path
                key={`b-${i}`}
                d={d}
                fill="none"
                stroke="var(--gb-branch)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {marriageLines.map((m, i) => {
              const isDivorced = m.marriage.status === "divorced";
              const slashX = user ? m.midX + 18 : m.midX;
              return (
                <g key={`m-${i}`}>
                  <path
                    d={m.pathD}
                    fill="none"
                    stroke={
                      isDivorced
                        ? "var(--gb-divorce)"
                        : "var(--gb-yellow-line)"
                    }
                    strokeWidth={isDivorced ? "2" : "2.5"}
                    strokeDasharray={isDivorced ? "6 4" : undefined}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {isDivorced && (
                    <g
                      stroke="var(--gb-red)"
                      strokeWidth="2"
                      strokeLinecap="round"
                    >
                      <line
                        x1={slashX - 5}
                        y1={m.midY + 6}
                        x2={slashX - 1}
                        y2={m.midY - 6}
                      />
                      <line
                        x1={slashX + 1}
                        y1={m.midY + 6}
                        x2={slashX + 5}
                        y2={m.midY - 6}
                      />
                    </g>
                  )}
                  {!user && !isDivorced && (
                    <circle
                      cx={m.midX}
                      cy={m.midY}
                      r="4"
                      fill="var(--gb-surface)"
                      stroke="var(--gb-yellow-line)"
                      strokeWidth="2"
                    />
                  )}
                </g>
              );
            })}
          </svg>

          {/* Lớp 1.5: Nút dấu (+) giữa đường nối vợ - chồng */}
          {user &&
            marriageLines.map((m, i) => {
              const isDivorced = m.marriage.status === "divorced";
              return (
                <button
                  key={`add-child-m-${i}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setFormMode({
                      type: "add-child",
                      parent: m.personA,
                      otherParent: m.personB,
                      nextBirthOrder: m.childCount + 1,
                    });
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    dragMoved.current = false;
                  }}
                  style={{ left: m.midX, top: m.midY }}
                  title={`Thêm con của ${m.personA.full_name} & ${m.personB.full_name}`}
                  className={`group/plus absolute z-20 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 bg-[var(--gb-surface)] text-sm leading-none font-bold shadow-sm transition-all duration-200 hover:z-30 hover:scale-125 hover:border-[var(--gb-red)] hover:bg-[var(--gb-red)] hover:text-[#fbf1c7] focus:outline-none ${
                    isDivorced
                      ? "border-[var(--gb-divorce)] text-[var(--gb-fg-muted)]"
                      : "border-[var(--gb-yellow-line)] text-[var(--gb-yellow)]"
                  }`}
                >
                  +
                  <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[var(--gb-fg)] px-2 py-0.5 text-[10px] font-medium text-[var(--gb-bg0)] opacity-0 shadow-sm transition-opacity duration-150 group-hover/plus:opacity-100">
                    Thêm con{isDivorced ? " (đã ly hôn)" : ""}
                  </span>
                </button>
              );
            })}

          {/* Lớp 2: Thành viên & nút dấu (+) theo ngữ cảnh */}
          {nodes.map(({ person, x, y }) => {
            const isFocus = person.id === focusId;
            const isSelected = person.id === detailId;
            const showInlineActions = Boolean(user && (isFocus || isSelected));
            const activeSpouseCount = spouseCountMap.get(person.id) ?? 0;
            const hasSpouse = activeSpouseCount > 0;
            const isMarriedIn = marriedInSet.has(person.id);
            const canAddParent =
              !isMarriedIn && (!person.father_id || !person.mother_id);
            const ownChildCount = childCountMap.get(person.id) ?? 0;
            const relation =
              relationMap.get(person.id) ?? `Đời ${person.generation}`;

            return (
              <div key={person.id}>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (dragMoved.current) return;
                    openPerson(person.id);
                  }}
                  style={{
                    left: x - NODE_WIDTH / 2,
                    top: y - RADIUS,
                    width: NODE_WIDTH,
                  }}
                  className="animate-content-in group absolute flex flex-col items-center transition-[left,top,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 focus:outline-none"
                >
                  <PersonAvatar
                    person={person}
                    size={AVATAR_SIZE}
                    className={`border-[3px] border-[var(--gb-surface)] shadow-md transition-all duration-300 ease-out group-hover:scale-105 ${
                      isFocus
                        ? "animate-focus-glow scale-[1.04]"
                        : isSelected
                          ? "ring-2 ring-[var(--gb-yellow-line)] ring-offset-2 ring-offset-[var(--gb-bg0)]"
                          : "ring-1 ring-[var(--gb-border)]"
                    }`}
                  />

                  <div className="mt-2 w-full truncate text-center text-xs font-semibold text-[var(--gb-fg)]">
                    {person.full_name}
                  </div>

                  <span
                    key={`${person.id}-${relation}`}
                    className={`animate-relation-pop mt-1 inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] leading-tight transition-colors duration-200 ${getRelationPillStyle(
                      relation,
                      isFocus
                    )}`}
                  >
                    {relation}
                  </span>
                </button>

                {showInlineActions && (
                  <>
                    {canAddParent && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setFormMode({ type: "add-parent", child: person });
                        }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          dragMoved.current = false;
                        }}
                        style={{ left: x, top: y - RADIUS - 15 }}
                        title="Thêm bố hoặc mẹ"
                        className="group/plus animate-relation-pop absolute z-20 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 border-[var(--gb-fg-muted)] bg-[var(--gb-surface)] text-sm leading-none font-bold text-[var(--gb-fg)] shadow-sm transition-all duration-200 hover:scale-125 hover:border-[var(--gb-red)] hover:bg-[var(--gb-red)] hover:text-[#fbf1c7]"
                      >
                        +
                        <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[var(--gb-fg)] px-2 py-0.5 text-[10px] font-medium text-[var(--gb-bg0)] opacity-0 transition-opacity group-hover/plus:opacity-100">
                          Thêm bố/mẹ
                        </span>
                      </button>
                    )}

                    {(!hasSpouse ||
                      (!isMarriedIn && activeSpouseCount === 1)) && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setFormMode({ type: "add-spouse", partner: person });
                        }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          dragMoved.current = false;
                        }}
                        style={{
                          left: hasSpouse ? x - RADIUS - 18 : x + RADIUS + 18,
                          top: y,
                        }}
                        title={`Thêm ${person.gender === "M" ? "vợ" : "chồng"}${hasSpouse ? " 2" : ""}`}
                        className="group/plus animate-relation-pop absolute z-20 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 border-[var(--gb-red)] bg-[var(--gb-surface)] text-sm leading-none font-bold text-[var(--gb-red)] shadow-sm transition-all duration-200 hover:scale-125 hover:bg-[var(--gb-red)] hover:text-[#fbf1c7]"
                      >
                        +
                        <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[var(--gb-fg)] px-2 py-0.5 text-[10px] font-medium text-[var(--gb-bg0)] opacity-0 transition-opacity group-hover/plus:opacity-100">
                          Thêm {person.gender === "M" ? "vợ" : "chồng"}
                          {hasSpouse ? " 2" : ""}
                        </span>
                      </button>
                    )}

                    {!hasSpouse && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setFormMode({
                            type: "add-child",
                            parent: person,
                            otherParent: null,
                            nextBirthOrder: ownChildCount + 1,
                          });
                        }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          dragMoved.current = false;
                        }}
                        style={{ left: x, top: y + RADIUS + 62 }}
                        title="Thêm con"
                        className="group/plus animate-relation-pop absolute z-20 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 border-[var(--gb-yellow-line)] bg-[var(--gb-surface)] text-sm leading-none font-bold text-[var(--gb-yellow)] shadow-sm transition-all duration-200 hover:scale-125 hover:border-[var(--gb-red)] hover:bg-[var(--gb-red)] hover:text-[#fbf1c7]"
                      >
                        +
                        <span className="pointer-events-none absolute top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[var(--gb-fg)] px-2 py-0.5 text-[10px] font-medium text-[var(--gb-bg0)] opacity-0 transition-opacity group-hover/plus:opacity-100">
                          Thêm con
                        </span>
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}
          </div>
        )}

        {/* Thanh điều khiển Zoom nổi ở đáy dành riêng cho điện thoại */}
        {people.length > 0 && !isPopupOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)]/92 p-1.5 text-[var(--gb-fg2)] shadow-lg backdrop-blur-md md:hidden"
          >
            <button
              onClick={() => zoomToScale((s) => s / 1.2)}
              aria-label="Thu nhỏ"
              className="flex h-8 w-8 items-center justify-center rounded-xl text-base font-semibold active:bg-[var(--gb-bg2)]"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => zoomToScale(1)}
              title="Đặt lại tỉ lệ 100%"
              className="w-11 rounded-lg py-1 text-center text-xs font-semibold tabular-nums text-[var(--gb-fg-muted)] active:bg-[var(--gb-bg2)]"
            >
              {Math.round(viewport.scale * 100)}%
            </button>
            <button
              onClick={() => zoomToScale((s) => s * 1.2)}
              aria-label="Phóng to"
              className="flex h-8 w-8 items-center justify-center rounded-xl text-base font-semibold active:bg-[var(--gb-bg2)]"
            >
              +
            </button>
            <div className="mx-0.5 h-5 w-px bg-[var(--gb-border)]" />
            <button
              onClick={() => centerTree({ animate: true })}
              className="rounded-xl px-2.5 py-1.5 text-xs font-semibold active:bg-[var(--gb-bg2)]"
            >
              Căn giữa
            </button>
          </div>
        )}

        {/* Popup thông tin chi tiết: Bottom Sheet trên điện thoại, Side Panel bên phải trên desktop */}
        <aside
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className={`absolute inset-x-2 bottom-2 z-30 flex max-h-[70dvh] flex-col overflow-hidden rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)]/96 text-[var(--gb-fg)] shadow-2xl backdrop-blur-md transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] select-text sm:inset-x-auto sm:top-4 sm:right-4 sm:bottom-auto sm:max-h-[calc(100%-2rem)] sm:w-96 ${
            isPopupOpen
              ? "translate-y-0 opacity-100 sm:translate-x-0"
              : "pointer-events-none translate-y-8 opacity-0 sm:translate-x-8 sm:translate-y-0"
          }`}
        >
          {detailPerson && detailRelatives && (
            <div
              key={detailPerson.id}
              className="animate-content-in flex min-h-0 flex-1 flex-col"
            >
              <div className="relative flex items-start justify-between border-b border-[var(--gb-border)] bg-[var(--gb-bg1)]/60 p-4">
                <div className="flex items-center gap-3.5">
                  <PersonAvatar
                    key={detailPerson.id}
                    person={detailPerson}
                    size={70}
                    className="border-[3px] border-[var(--gb-surface)] shadow-md ring-1 ring-[var(--gb-border)]"
                  />
                  <div>
                    <h2 className="text-base font-bold text-[var(--gb-fg)]">
                      {detailPerson.full_name}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="rounded-full bg-[var(--gb-bg2)] px-2.5 py-0.5 font-medium text-[var(--gb-fg2)]">
                        Đời thứ {detailPerson.generation}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-medium ${
                          detailPerson.gender === "M"
                            ? "bg-[var(--gb-blue-soft)] text-[var(--gb-blue)]"
                            : "bg-[var(--gb-purple-soft)] text-[var(--gb-purple)]"
                        }`}
                      >
                        {detailPerson.gender === "M" ? "Nam" : "Nữ"}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-medium ${
                          detailPerson.death_lunar
                            ? "bg-[var(--gb-bg2)] text-[var(--gb-fg-muted)]"
                            : "bg-[var(--gb-green-soft)] text-[var(--gb-green)]"
                        }`}
                      >
                        {detailPerson.death_lunar ? "Đã mất" : "Còn sống"}
                      </span>
                      {focusPerson && detailPerson.id !== focusPerson.id && (
                        <span className="rounded-full bg-[var(--gb-yellow-soft)] px-2.5 py-0.5 font-medium text-[var(--gb-yellow)]">
                          {relationMap.get(detailPerson.id)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setDetailId(null)}
                  aria-label="Đóng"
                  className="rounded-xl p-1.5 text-[var(--gb-fg-muted)] transition-colors hover:bg-[var(--gb-bg2)] hover:text-[var(--gb-fg)]"
                >
                  ✕
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm text-[var(--gb-fg2)]">
                <div className="space-y-2.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-bg1)]/70 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--gb-fg-muted)]">
                      Ngày tháng năm sinh
                    </span>
                    <span className="font-semibold text-[var(--gb-fg)]">
                      {detailPerson.birth_date ||
                        detailPerson.birth_year ||
                        "Chưa rõ"}
                    </span>
                  </div>
                  {detailPerson.death_lunar && (
                    <div className="flex items-center justify-between gap-2 border-t border-[var(--gb-border)]/70 pt-2">
                      <span className="text-xs text-[var(--gb-fg-muted)]">
                        Ngày giỗ (Âm lịch)
                      </span>
                      <span className="font-semibold text-[var(--gb-fg)]">
                        {detailPerson.death_lunar}
                      </span>
                    </div>
                  )}
                  {detailPerson.note && (
                    <div className="border-t border-[var(--gb-border)]/70 pt-2">
                      <div className="text-xs text-[var(--gb-fg-muted)]">
                        Ghi chú
                      </div>
                      <p className="mt-1 leading-relaxed text-[var(--gb-fg)]">
                        {detailPerson.note}
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <div className="text-[11px] font-semibold tracking-wider text-[var(--gb-fg-muted)] uppercase">
                    Gia đình trực tiếp
                  </div>

                  {(detailRelatives.father || detailRelatives.mother) && (
                    <div className="space-y-1.5">
                      <div className="text-xs text-[var(--gb-fg-muted)]">
                        Bố / Mẹ
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {detailRelatives.father && (
                          <button
                            onClick={() => openPerson(detailRelatives.father!.id)}
                            className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-bg0)] px-3 py-1.5 text-xs font-medium text-[var(--gb-fg)] transition-all hover:-translate-y-0.5 hover:border-[var(--gb-yellow)]"
                          >
                            Bố: {detailRelatives.father.full_name}
                          </button>
                        )}
                        {detailRelatives.mother && (
                          <button
                            onClick={() => openPerson(detailRelatives.mother!.id)}
                            className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-bg0)] px-3 py-1.5 text-xs font-medium text-[var(--gb-fg)] transition-all hover:-translate-y-0.5 hover:border-[var(--gb-yellow)]"
                          >
                            Mẹ: {detailRelatives.mother.full_name}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {detailRelatives.spouseEntries.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs text-[var(--gb-fg-muted)]">
                        {detailPerson.gender === "M" ? "Vợ" : "Chồng"} (
                        {detailRelatives.spouseEntries.length})
                      </div>
                      <div className="space-y-1.5">
                        {detailRelatives.spouseEntries.map(
                          ({ spouse: sp, marriage }, idx) => {
                            const isDivorced = marriage.status === "divorced";
                            return (
                              <div
                                key={marriage.id}
                                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-bg0)] px-2.5 py-1.5"
                              >
                                <button
                                  onClick={() => openPerson(sp.id)}
                                  className="flex min-w-0 items-center gap-1.5 text-left text-xs font-medium text-[var(--gb-fg)] hover:text-[var(--gb-red)]"
                                >
                                  <span className="truncate">{sp.full_name}</span>
                                  {detailRelatives.spouseEntries.length > 1 && (
                                    <span className="shrink-0 rounded bg-[var(--gb-bg2)] px-1.5 py-0.5 text-[10px] text-[var(--gb-fg-muted)]">
                                      #{idx + 1}
                                    </span>
                                  )}
                                  {isDivorced && (
                                    <span className="shrink-0 rounded bg-[var(--gb-red-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--gb-red)]">
                                      Đã ly hôn
                                    </span>
                                  )}
                                </button>
                                {user && (
                                  <button
                                    onClick={() =>
                                      handleToggleMarriageStatus(marriage)
                                    }
                                    className="shrink-0 rounded-lg border border-[var(--gb-border)] bg-[var(--gb-surface)] px-2 py-1 text-[10px] font-medium text-[var(--gb-fg-muted)] transition-colors hover:text-[var(--gb-fg)]"
                                  >
                                    {isDivorced
                                      ? "Đang chung sống"
                                      : "Đánh dấu ly hôn"}
                                  </button>
                                )}
                              </div>
                            );
                          }
                        )}
                      </div>
                    </div>
                  )}

                  {detailRelatives.children.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs text-[var(--gb-fg-muted)]">
                        Con cái ({detailRelatives.children.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {detailRelatives.children.map((ch) => (
                          <button
                            key={ch.id}
                            onClick={() => openPerson(ch.id)}
                            className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-bg0)] px-3 py-1.5 text-xs font-medium text-[var(--gb-fg)] transition-all hover:-translate-y-0.5 hover:border-[var(--gb-yellow)]"
                          >
                            {ch.full_name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2 border-t border-[var(--gb-border)] bg-[var(--gb-bg1)]/60 px-4 py-3">
                {user && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() =>
                        setFormMode({ type: "edit", person: detailPerson })
                      }
                      className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] py-1.5 text-xs font-semibold text-[var(--gb-fg)] transition-colors hover:bg-[var(--gb-bg2)]"
                    >
                      Chỉnh sửa
                    </button>
                    <button
                      onClick={() =>
                        setFormMode({
                          type: "add-child",
                          parent: detailPerson,
                          otherParent: detailRelatives.spouses[0] ?? null,
                          nextBirthOrder: detailRelatives.children.length + 1,
                        })
                      }
                      className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] py-1.5 text-xs font-semibold text-[var(--gb-fg)] transition-colors hover:border-[var(--gb-yellow)]"
                    >
                      + Thêm con
                    </button>
                    {!marriedInSet.has(detailPerson.id) && (
                      <button
                        onClick={() =>
                          setFormMode({
                            type: "add-spouse",
                            partner: detailPerson,
                          })
                        }
                        className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] py-1.5 text-xs font-semibold text-[var(--gb-fg)] transition-colors hover:border-[var(--gb-red)]"
                      >
                        + Thêm {detailPerson.gender === "M" ? "vợ" : "chồng"}
                      </button>
                    )}
                    <button
                      disabled={deletingId === detailPerson.id}
                      onClick={() =>
                        setDeleteTarget({
                          person: detailPerson,
                          childCount: detailRelatives.children.length,
                        })
                      }
                      className="rounded-xl border border-[var(--gb-red)]/35 bg-[var(--gb-red-soft)] py-1.5 text-xs font-semibold text-[var(--gb-red)] transition-colors hover:bg-[var(--gb-red)] hover:text-[#fbf1c7] disabled:opacity-50"
                    >
                      {deletingId === detailPerson.id ? "Đang xóa..." : "Xóa"}
                    </button>
                  </div>
                )}

                {focusPerson?.id === detailPerson.id ? (
                  <div className="flex items-center justify-center gap-1.5 py-0.5 text-xs font-medium text-[var(--gb-red)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--gb-red)]" />
                    Đang xem xưng hô theo góc nhìn của người này (Tôi)
                  </div>
                ) : (
                  <button
                    onClick={() => setFocusId(detailPerson.id)}
                    className="w-full rounded-xl bg-[var(--gb-red)] py-2 text-xs font-semibold text-[#fbf1c7] shadow-sm transition-colors hover:bg-[var(--gb-red-hover)] active:scale-[0.99]"
                  >
                    Đặt làm góc nhìn xưng hô (Tôi)
                  </button>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {showLogin && (
        <LoginModal
          onClose={() => setShowLogin(false)}
          onSuccess={(loggedInUser) => {
            setUser(loggedInUser);
            setShowLogin(false);
          }}
        />
      )}

      {formMode && (
        <PersonFormModal
          mode={formMode}
          treeId={activeTreeId}
          people={people}
          onClose={() => setFormMode(null)}
          onSaved={async (savedId) => {
            if (people.length === 0) {
              pendingCenterRef.current = true;
            }
            await refreshData({ showOverlay: false });
            setFormMode(null);
            if (savedId) {
              setDetailId(savedId);
              setLastDetailId(savedId);
            }
          }}
        />
      )}

      {deleteTarget && (
        <DeleteConfirmModal
          person={deleteTarget.person}
          childCount={deleteTarget.childCount}
          loading={deletingId === deleteTarget.person.id}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={handleConfirmDelete}
        />
      )}

      <LoadingOverlay
        visible={isInitialLoading || isSyncing}
        label={
          isSyncing ? "Đang cập nhật gia phả..." : "Đang tải gia phả..."
        }
      />
    </div>
  );
}
