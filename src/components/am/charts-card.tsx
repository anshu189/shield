"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { ChevronLeft, ChevronRight, ImagePlus, Trash2, X } from "lucide-react";
import { toast } from "@/components/motion/animated-toast-stack";
import { formatDay } from "@/lib/am";
import { addChart, chartUrls, kb, MAX_PER_DAY, type ChartImage } from "@/lib/images";
import { useShieldStore } from "@/lib/store";

/* Chart screenshots for one day: paste (Cmd/Ctrl + V anywhere on the page),
   drop onto the card, or pick files. Every image is shrunk and converted to WebP first. */
export function ChartsCard({ date }: { date: string }) {
  const { dayOf, addImage, removeImage, userId } = useShieldStore();
  const images = dayOf(date).images ?? [];
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(0); // images being optimized / uploaded
  const [over, setOver] = useState(false); // dragging a file over the card
  const [open, setOpen] = useState<number | null>(null); // viewer index
  const [asking, setAsking] = useState<string | null>(null); // image whose delete waits for a yes
  const input = useRef<HTMLInputElement>(null);

  /* links for private files */
  const key = images.map((i) => i.id).join(",");
  useEffect(() => {
    let live = true;
    chartUrls(images).then((u) => live && setUrls(u));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const add = useCallback(
    async (files: File[]) => {
      const pics = files.filter((f) => f.type.startsWith("image/"));
      if (!pics.length) return;
      const room = MAX_PER_DAY - images.length;
      if (room <= 0) return toast.error("Image not added", { description: `Up to ${MAX_PER_DAY} images per day.` });
      const take = pics.slice(0, room);
      setBusy((n) => n + take.length);
      for (const f of take) {
        try {
          const img = await addChart(f, date, userId);
          addImage(date, img);
          const saved = img.original > img.bytes ? `, ${Math.round((1 - img.bytes / img.original) * 100)} % smaller` : "";
          toast.success("Chart added", { description: `${img.type === "image/webp" ? "WebP" : "JPEG"}, ${kb(img.bytes)}${saved}` });
        } catch (e) {
          toast.error("Image not added", { description: e instanceof Error ? e.message : "Try again." });
        } finally {
          setBusy((n) => n - 1);
        }
      }
    },
    [addImage, date, images.length, userId],
  );

  /* Cmd/Ctrl + V anywhere on Dashboard; text pastes into fields stay untouched */
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (!files.length) return;
      e.preventDefault();
      void add(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [add]);

  /* viewer keys */
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((i) => (i === null ? i : (i + 1) % images.length));
      if (e.key === "ArrowLeft") setOpen((i) => (i === null ? i : (i - 1 + images.length) % images.length));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, images.length]);

  useEffect(() => {
    if (open !== null && open >= images.length) setOpen(images.length ? images.length - 1 : null);
  }, [open, images.length]);

  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void add([...e.dataTransfer.files]);
  };

  const shown = open !== null ? images[open] : null;

  return (
    <section
      className="card span-12 charts"
      aria-labelledby="h-charts"
      data-over={over || undefined}
      onDragOver={(e) => {
        if ([...e.dataTransfer.types].includes("Files")) {
          e.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false);
      }}
      onDrop={drop}
    >
      <div className="card-head">
        <h2 id="h-charts" className="card-title">Charts</h2>
        <button type="button" className="text-btn charts-add" onClick={() => input.current?.click()}>
          <ImagePlus size={14} aria-hidden /> Add image
        </button>
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            void add([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
      </div>

      {images.length === 0 && busy === 0 ? (
        <button type="button" className="charts-empty" onClick={() => input.current?.click()}>
          <ImagePlus size={20} aria-hidden />
          <span>Paste a chart with ⌘V / Ctrl+V, drop an image here, or click to choose a file.</span>
          <span className="charts-empty-sub">Images are converted to WebP and shrunk before they're saved.</span>
        </button>
      ) : (
        <ul className="charts-grid">
          {images.map((img, i) => (
            <li key={img.id} className="chart-tile">
              <button type="button" className="chart-open" onClick={() => setOpen(i)} aria-label={`Open chart ${i + 1}`}>
                {urls[img.id] ? <img src={urls[img.id]} alt={`Chart ${i + 1}, ${formatDay(date)}`} loading="lazy" /> : <span className="chart-wait" />}
              </button>
              <span className="chart-meta">{kb(img.bytes)}</span>
              {asking === img.id ? (
                <span className="chart-ask">
                  <button type="button" className="text-btn" onClick={() => setAsking(null)}>Cancel</button>
                  <button
                    type="button"
                    className="del-yes"
                    onClick={() => {
                      setAsking(null);
                      removeImage(date, img.id);
                      toast.success("Image removed");
                    }}
                  >
                    Delete
                  </button>
                </span>
              ) : (
                <button type="button" className="chart-del" aria-label={`Delete chart ${i + 1}`} onClick={() => setAsking(img.id)}>
                  <Trash2 size={14} aria-hidden />
                </button>
              )}
            </li>
          ))}
          {Array.from({ length: busy }, (_, i) => (
            <li key={`busy-${i}`} className="chart-tile">
              <span className="chart-open chart-busy">Optimizing</span>
            </li>
          ))}
        </ul>
      )}

      {shown && (
        <div className="viewer" role="dialog" aria-modal="true" aria-label="Chart viewer" onClick={() => setOpen(null)}>
          <div className="viewer-bar" onClick={(e) => e.stopPropagation()}>
            <span>
              {formatDay(date)}, chart {open! + 1} of {images.length}, {shown.w} × {shown.h}, {kb(shown.bytes)}
            </span>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => setOpen(null)}>
              <X size={16} />
            </button>
          </div>
          {urls[shown.id] && <img className="viewer-img" src={urls[shown.id]} alt={`Chart ${open! + 1}`} onClick={(e) => e.stopPropagation()} />}
          {images.length > 1 && (
            <>
              <button
                type="button"
                className="icon-btn viewer-prev"
                aria-label="Previous chart"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen((open! - 1 + images.length) % images.length);
                }}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                className="icon-btn viewer-next"
                aria-label="Next chart"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen((open! + 1) % images.length);
                }}
              >
                <ChevronRight size={18} />
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

export type { ChartImage };
