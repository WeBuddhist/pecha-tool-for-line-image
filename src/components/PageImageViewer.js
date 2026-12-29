import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

const MIN_ZOOM = 1; // page fits the width of the viewer
const MAX_ZOOM = 8;
const ZOOM_STEP = 0.5;

const clampZoom = (zoom) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

/**
 * Image viewer for full page tasks. The zoom stays where the user leaves it:
 * scroll or drag to move around, buttons / slider / Ctrl + wheel to zoom.
 */
const PageImageViewer = ({ task }) => {
  const viewportRef = useRef(null);
  const dragRef = useRef(null);
  const zoomRef = useRef(MIN_ZOOM);
  const pendingScrollRef = useRef(null);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [isDragging, setIsDragging] = useState(false);
  const url = task?.url;

  // Zoom while keeping the given point (default: centre) of the view in place
  const zoomTo = useCallback((nextZoom, point) => {
    const viewport = viewportRef.current;
    const next = clampZoom(nextZoom);
    const ratio = next / zoomRef.current;
    if (!viewport || ratio === 1) return;

    const x = point?.x ?? viewport.clientWidth / 2;
    const y = point?.y ?? viewport.clientHeight / 2;
    const from = pendingScrollRef.current ?? {
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
    pendingScrollRef.current = {
      left: Math.max(0, (from.left + x) * ratio - x),
      top: Math.max(0, (from.top + y) * ratio - y),
    };
    zoomRef.current = next;
    setZoom(next);
  }, []);

  // Scroll only once the image has its new size
  useLayoutEffect(() => {
    if (!pendingScrollRef.current) return;
    viewportRef.current.scrollLeft = pendingScrollRef.current.left;
    viewportRef.current.scrollTop = pendingScrollRef.current.top;
    pendingScrollRef.current = null;
  }, [zoom]);

  // Start each new page from its top left corner, at the zoom already chosen
  useEffect(() => {
    viewportRef.current?.scrollTo(0, 0);
  }, [url]);

  // React adds wheel listeners as passive, so preventDefault needs a native one
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const handleWheel = (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = viewport.getBoundingClientRect();
      zoomTo(zoomRef.current * Math.exp(-event.deltaY * 0.005), {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      });
    };
    viewport.addEventListener("wheel", handleWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", handleWheel);
  }, [zoomTo]);

  const handlePointerDown = (event) => {
    // touch screens already scroll the viewer natively
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const viewport = viewportRef.current;
    const rect = viewport.getBoundingClientRect();
    // leave the scrollbars and the resize handle alone
    if (
      event.clientX - rect.left > viewport.clientWidth ||
      event.clientY - rect.top > viewport.clientHeight
    ) {
      return;
    }
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
    viewport.setPointerCapture(event.pointerId);
    setIsDragging(true);
  };

  const handlePointerMove = (event) => {
    if (!dragRef.current) return;
    const { x, y, left, top } = dragRef.current;
    viewportRef.current.scrollLeft = left - (event.clientX - x);
    viewportRef.current.scrollTop = top - (event.clientY - y);
  };

  const stopDragging = () => {
    dragRef.current = null;
    setIsDragging(false);
  };

  const buttonClass =
    "border border-black rounded-md px-3 py-0.5 bg-white disabled:opacity-40";

  return (
    <div className="w-full flex flex-col gap-2 text-black font-sans text-base">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={buttonClass}
          onClick={() => zoomTo(zoom - ZOOM_STEP)}
          disabled={zoom <= MIN_ZOOM}
          aria-label="Zoom out"
        >
          −
        </button>
        <input
          type="range"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.1}
          value={zoom}
          onChange={(event) => zoomTo(Number(event.target.value))}
          className="w-40"
          aria-label="Zoom"
        />
        <button
          type="button"
          className={buttonClass}
          onClick={() => zoomTo(zoom + ZOOM_STEP)}
          disabled={zoom >= MAX_ZOOM}
          aria-label="Zoom in"
        >
          +
        </button>
        <span className="w-14 text-right">{Math.round(zoom * 100)}%</span>
        <button
          type="button"
          className={buttonClass}
          onClick={() => zoomTo(MIN_ZOOM)}
          disabled={zoom === MIN_ZOOM}
        >
          Whole page
        </button>
        <span className="text-sm text-gray-600">
          Drag or scroll to move. Ctrl + scroll to zoom.
        </span>
      </div>
      <div
        ref={viewportRef}
        data-testid="page-image-viewer"
        className={`w-full h-[38vh] min-h-[160px] resize-y overflow-auto border border-gray-300 rounded-md bg-gray-100 select-none ${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
      >
        {/* The original file, not next/image: resized copies blur when zoomed */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={url}
          src={url}
          alt="page"
          draggable={false}
          className="block max-w-none h-auto"
          style={{ width: `${zoom * 100}%` }}
        />
      </div>
    </div>
  );
};

export default PageImageViewer;
