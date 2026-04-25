"use client";

import { removeBackground } from "@imgly/background-removal";
import gsap from "gsap";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";

type FontOption = {
  value: string;
  label: string;
};

type StylePreset = {
  id: string;
  name: string;
  tagline: string;
  settings: {
    text: string;
    fontFamily: string;
    fontSize: number;
    fontWeight: number;
    xPercent: number;
    yPercent: number;
    color: string;
  };
};

type MaskRefineOptions = {
  enabled: boolean;
  threshold: number;
  edgeAdjust: number;
  feather: number;
};

const FONT_OPTIONS: FontOption[] = [
  { value: "bebas", label: "Bebas" },
  { value: "impact", label: "Impact" },
  { value: "oswald", label: "Oswald" },
  { value: "montserrat", label: "Montserrat" },
  { value: "condensed", label: "Condensed" },
];

const STYLE_PRESETS: StylePreset[] = [
  {
    id: "street",
    name: "Street",
    tagline: "Bold graffiti energy",
    settings: {
      text: "INSANE",
      fontFamily: "impact",
      fontSize: 150,
      fontWeight: 900,
      xPercent: 50,
      yPercent: 67,
      color: "#ff5a1f",
    },
  },
  {
    id: "magazine",
    name: "Magazine",
    tagline: "Editorial and minimal",
    settings: {
      text: "COVER",
      fontFamily: "montserrat",
      fontSize: 118,
      fontWeight: 700,
      xPercent: 50,
      yPercent: 26,
      color: "#f2b705",
    },
  },
  {
    id: "sports",
    name: "Sports Poster",
    tagline: "Arena headline impact",
    settings: {
      text: "CHAMP",
      fontFamily: "bebas",
      fontSize: 165,
      fontWeight: 800,
      xPercent: 50,
      yPercent: 72,
      color: "#00a2ff",
    },
  },
];

const DEFAULT_COLOR = "#ff6b2c";

const FONT_STACK_MAP: Record<string, string> = {
  bebas: "'Bebas Neue', Impact, sans-serif",
  impact: "Impact, 'Arial Black', sans-serif",
  oswald: "Oswald, 'Arial Narrow', sans-serif",
  montserrat: "Montserrat, Arial, sans-serif",
  condensed: "'Arial Narrow', Arial, sans-serif",
};

function getCanvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
        return;
      }

      reject(new Error("Could not export canvas image."));
    }, "image/png");
  });
}

async function loadImageBitmap(source: File | Blob): Promise<ImageBitmap> {
  return createImageBitmap(source);
}

function applyAlphaThreshold(alpha: Uint8ClampedArray, threshold: number): void {
  for (let index = 0; index < alpha.length; index += 1) {
    alpha[index] = alpha[index] >= threshold ? alpha[index] : 0;
  }
}

function morphAlpha(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  mode: "grow" | "shrink",
  iterations: number
): Uint8ClampedArray {
  if (iterations <= 0) {
    return source;
  }

  let current = source;
  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const next = new Uint8ClampedArray(current.length);

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = y * width + x;
        let candidate = mode === "grow" ? 0 : 255;

        for (let oy = -1; oy <= 1; oy += 1) {
          const ny = y + oy;
          if (ny < 0 || ny >= height) {
            continue;
          }

          for (let ox = -1; ox <= 1; ox += 1) {
            const nx = x + ox;
            if (nx < 0 || nx >= width) {
              continue;
            }

            const neighbor = current[ny * width + nx];
            if (mode === "grow") {
              candidate = Math.max(candidate, neighbor);
            } else {
              candidate = Math.min(candidate, neighbor);
            }
          }
        }

        next[index] = candidate;
      }
    }

    current = next;
  }

  return current;
}

function featherAlpha(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number
): Uint8ClampedArray {
  if (radius <= 0) {
    return source;
  }

  let current = source;
  for (let pass = 0; pass < radius; pass += 1) {
    const next = new Uint8ClampedArray(current.length);

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = y * width + x;
        let total = 0;
        let count = 0;

        for (let oy = -1; oy <= 1; oy += 1) {
          const ny = y + oy;
          if (ny < 0 || ny >= height) {
            continue;
          }

          for (let ox = -1; ox <= 1; ox += 1) {
            const nx = x + ox;
            if (nx < 0 || nx >= width) {
              continue;
            }

            total += current[ny * width + nx];
            count += 1;
          }
        }

        next[index] = Math.round(total / Math.max(1, count));
      }
    }

    current = next;
  }

  return current;
}

async function refineSubjectMask(
  subjectBitmap: ImageBitmap,
  options: MaskRefineOptions,
  width: number,
  height: number
): Promise<ImageBitmap> {
  if (!options.enabled) {
    return subjectBitmap;
  }

  const refineCanvas = document.createElement("canvas");
  refineCanvas.width = width;
  refineCanvas.height = height;
  const refineContext = refineCanvas.getContext("2d");

  if (!refineContext) {
    return subjectBitmap;
  }

  refineContext.drawImage(subjectBitmap, 0, 0, width, height);
  const imageData = refineContext.getImageData(0, 0, width, height);
  const data = imageData.data;
  const alpha = new Uint8ClampedArray(width * height);

  for (let pixel = 0; pixel < alpha.length; pixel += 1) {
    alpha[pixel] = data[pixel * 4 + 3];
  }

  applyAlphaThreshold(alpha, options.threshold);

  const morphologyIterations = Math.abs(options.edgeAdjust);
  const morphed =
    options.edgeAdjust > 0
      ? morphAlpha(alpha, width, height, "grow", morphologyIterations)
      : options.edgeAdjust < 0
        ? morphAlpha(alpha, width, height, "shrink", morphologyIterations)
        : alpha;

  const feathered = featherAlpha(morphed, width, height, options.feather);

  for (let pixel = 0; pixel < alpha.length; pixel += 1) {
    data[pixel * 4 + 3] = feathered[pixel];
  }

  refineContext.putImageData(imageData, 0, 0);
  subjectBitmap.close();
  return createImageBitmap(refineCanvas);
}

function drawSpacedText(
  context: CanvasRenderingContext2D,
  content: string,
  centerX: number,
  centerY: number,
  spacing: number
): void {
  const letters = content.split("");
  const widths = letters.map((letter) => context.measureText(letter).width);
  const totalWidth =
    widths.reduce((sum, width) => sum + width, 0) + spacing * (letters.length - 1);
  let cursorX = centerX - totalWidth / 2;

  for (let index = 0; index < letters.length; index += 1) {
    const glyph = letters[index];
    const glyphWidth = widths[index];
    const drawX = cursorX + glyphWidth / 2;

    context.strokeText(glyph, drawX, centerY);
    context.fillText(glyph, drawX, centerY);
    cursorX += glyphWidth + spacing;
  }
}

export default function Home() {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<string | null>(null);
  const [text, setText] = useState("INSANE");
  const [fontFamily, setFontFamily] = useState("bebas");
  const [fontSize, setFontSize] = useState(140);
  const [fontWeight, setFontWeight] = useState(800);
  const [xPercent, setXPercent] = useState(50);
  const [yPercent, setYPercent] = useState(65);
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [dragActive, setDragActive] = useState(false);
  const [refineMask, setRefineMask] = useState(false);
  const [alphaThreshold, setAlphaThreshold] = useState(110);
  const [edgeAdjust, setEdgeAdjust] = useState(0);
  const [feather, setFeather] = useState(1);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canGenerate = useMemo(() => {
    return Boolean(file) && text.trim().length > 0 && !isProcessing;
  }, [file, text, isProcessing]);

  useEffect(() => {
    if (!rootRef.current) {
      return;
    }

    const context = gsap.context(() => {
      gsap.fromTo(
        ".hero-fade",
        { opacity: 0, y: 24 },
        {
          opacity: 1,
          y: 0,
          duration: 0.9,
          ease: "power3.out",
          stagger: 0.08,
        }
      );
    }, rootRef);

    return () => context.revert();
  }, []);

  useEffect(() => {
    return () => {
      if (sourceUrl) {
        URL.revokeObjectURL(sourceUrl);
      }

      if (resultUrl) {
        URL.revokeObjectURL(resultUrl);
      }
    };
  }, [sourceUrl, resultUrl]);

  const updateFile = (selectedFile: File | null): void => {
    if (!selectedFile) {
      return;
    }

    if (!selectedFile.type.startsWith("image/")) {
      setError("Please upload a valid image file.");
      return;
    }

    if (sourceUrl) {
      URL.revokeObjectURL(sourceUrl);
    }

    if (resultUrl) {
      URL.revokeObjectURL(resultUrl);
      setResultUrl(null);
    }

    setFile(selectedFile);
    setSourceUrl(URL.createObjectURL(selectedFile));
    setError(null);
  };

  const onSelectFile = (event: React.ChangeEvent<HTMLInputElement>): void => {
    updateFile(event.target.files?.[0] ?? null);
  };

  const onDropFile = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragActive(false);
    updateFile(event.dataTransfer.files?.[0] ?? null);
  };

  const onDragOver = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragActive(true);
  };

  const onDragLeave = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragActive(false);
  };

  const applyPreset = (preset: StylePreset): void => {
    setActivePreset(preset.id);
    setText(preset.settings.text);
    setFontFamily(preset.settings.fontFamily);
    setFontSize(preset.settings.fontSize);
    setFontWeight(preset.settings.fontWeight);
    setXPercent(preset.settings.xPercent);
    setYPercent(preset.settings.yPercent);
    setColor(preset.settings.color);
  };

  const onGenerate = async (): Promise<void> => {
    if (!file || !text.trim()) {
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      const [baseBitmap, foregroundBlob] = await Promise.all([
        loadImageBitmap(file),
        removeBackground(file, {
          model: "isnet_quint8",
          output: {
            format: "image/png",
            quality: 1,
          },
        }),
      ]);
      const rawSubjectBitmap = await loadImageBitmap(foregroundBlob);
      const subjectBitmap = await refineSubjectMask(
        rawSubjectBitmap,
        {
          enabled: refineMask,
          threshold: alphaThreshold,
          edgeAdjust,
          feather,
        },
        baseBitmap.width,
        baseBitmap.height
      );

      const canvas = document.createElement("canvas");
      canvas.width = baseBitmap.width;
      canvas.height = baseBitmap.height;

      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("Could not initialize canvas context.");
      }

      context.drawImage(baseBitmap, 0, 0);

      const stack = FONT_STACK_MAP[fontFamily] ?? FONT_STACK_MAP.bebas;
      const centerX = (xPercent / 100) * canvas.width;
      const centerY = (yPercent / 100) * canvas.height;
      const spacing = Math.max(1, Math.round(fontSize * 0.08));

      context.font = `${fontWeight} ${fontSize}px ${stack}`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.strokeStyle = "rgba(0, 0, 0, 0.26)";
      context.lineJoin = "round";
      context.lineWidth = Math.max(1, Math.round(fontSize * 0.05));
      context.fillStyle = color;

      drawSpacedText(context, text.trim().toUpperCase().slice(0, 80), centerX, centerY, spacing);

      context.drawImage(subjectBitmap, 0, 0, canvas.width, canvas.height);
      baseBitmap.close();
      subjectBitmap.close();

      const outputBlob = await getCanvasBlob(canvas);
      if (resultUrl) {
        URL.revokeObjectURL(resultUrl);
      }

      setResultUrl(URL.createObjectURL(outputBlob));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Something went wrong while generating the image."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const downloadReady = Boolean(resultUrl);

  return (
    <div ref={rootRef} className="relative min-h-screen overflow-hidden p-5 md:p-8">
      <div className="hero-fade pointer-events-none absolute inset-0 opacity-60">
        <div className="absolute -left-20 top-8 h-64 w-64 rounded-full bg-[radial-gradient(circle_at_center,#ff7538_0%,transparent_62%)] blur-lg" />
        <div className="absolute right-0 top-1/3 h-80 w-80 rounded-full bg-[radial-gradient(circle_at_center,#00a2ff_0%,transparent_58%)] blur-2xl" />
      </div>

      <main className="relative mx-auto flex w-full max-w-6xl flex-col gap-6">
        <section className="hero-fade rounded-3xl border border-white/20 bg-white/75 p-6 shadow-[0_20px_80px_-40px_rgba(0,0,0,0.5)] backdrop-blur-xl md:p-8">
          <p className="font-display text-sm uppercase tracking-[0.2em] text-sky-800">
            Subject Layer Composer
          </p>
          <h1 className="mt-3 max-w-3xl font-display text-4xl leading-[1.04] text-slate-900 md:text-6xl">
            Drop text behind your subject in one click.
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-700 md:text-base">
            Upload an image, write your text, and this MVP segments the main
            subject to create a layered poster effect.
          </p>
        </section>

        <section className="grid gap-6 lg:grid-cols-[380px_1fr]">
          <aside className="hero-fade rounded-3xl border border-slate-100/70 bg-white/85 p-5 shadow-[0_24px_70px_-42px_rgba(0,0,0,0.6)] backdrop-blur-xl md:p-6">
            <h2 className="font-display text-xl text-slate-900">Controls</h2>

            <div className="mt-5 space-y-4 text-sm text-slate-700">
              <label className="block space-y-2">
                <span className="font-semibold">Upload image</span>
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={onSelectFile}
                  className="hidden"
                />
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => inputRef.current?.click()}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      inputRef.current?.click();
                    }
                  }}
                  onDrop={onDropFile}
                  onDragOver={onDragOver}
                  onDragLeave={onDragLeave}
                  className={`rounded-xl border-2 border-dashed px-4 py-5 text-center transition ${
                    dragActive
                      ? "border-sky-500 bg-sky-50 text-sky-900"
                      : "border-slate-300 bg-white text-slate-600"
                  }`}
                >
                  {file ? (
                    <p className="font-medium text-slate-800">{file.name}</p>
                  ) : (
                    <>
                      <p className="font-semibold">Drag and drop image here</p>
                      <p className="mt-1 text-xs">or click to browse files</p>
                    </>
                  )}
                </div>
              </label>

              <div className="space-y-2">
                <span className="font-semibold">Style Packs</span>
                <div className="grid grid-cols-1 gap-2">
                  {STYLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className={`rounded-xl border px-3 py-2 text-left transition ${
                        activePreset === preset.id
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <p className="font-semibold">{preset.name}</p>
                      <p className="text-xs opacity-80">{preset.tagline}</p>
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-2">
                <span className="font-semibold">Text</span>
                <input
                  type="text"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  maxLength={80}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm uppercase"
                />
              </label>

              <label className="block space-y-2">
                <span className="font-semibold">Font</span>
                <select
                  value={fontFamily}
                  onChange={(event) => setFontFamily(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {FONT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-2">
                <span className="font-semibold">Font size: {fontSize}px</span>
                <input
                  type="range"
                  min={20}
                  max={300}
                  value={fontSize}
                  onChange={(event) => setFontSize(Number(event.target.value))}
                  className="w-full"
                />
              </label>

              <label className="block space-y-2">
                <span className="font-semibold">Font weight: {fontWeight}</span>
                <input
                  type="range"
                  min={300}
                  max={900}
                  step={100}
                  value={fontWeight}
                  onChange={(event) => setFontWeight(Number(event.target.value))}
                  className="w-full"
                />
              </label>

              <label className="block space-y-2">
                <span className="font-semibold">Horizontal position: {xPercent}%</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={xPercent}
                  onChange={(event) => setXPercent(Number(event.target.value))}
                  className="w-full"
                />
              </label>

              <label className="block space-y-2">
                <span className="font-semibold">Vertical position: {yPercent}%</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={yPercent}
                  onChange={(event) => setYPercent(Number(event.target.value))}
                  className="w-full"
                />
              </label>

              <label className="block space-y-2">
                <span className="font-semibold">Text color</span>
                <input
                  type="color"
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white p-1"
                />
              </label>

              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Mask Refinement (optional)</span>
                  <label className="inline-flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={refineMask}
                      onChange={(event) => setRefineMask(event.target.checked)}
                    />
                    Enable
                  </label>
                </div>

                {refineMask ? (
                  <div className="mt-3 space-y-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium">Alpha threshold: {alphaThreshold}</span>
                      <input
                        type="range"
                        min={1}
                        max={255}
                        value={alphaThreshold}
                        onChange={(event) => setAlphaThreshold(Number(event.target.value))}
                        className="w-full"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs font-medium">Edge adjust: {edgeAdjust}</span>
                      <input
                        type="range"
                        min={-6}
                        max={6}
                        value={edgeAdjust}
                        onChange={(event) => setEdgeAdjust(Number(event.target.value))}
                        className="w-full"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs font-medium">Feather: {feather}</span>
                      <input
                        type="range"
                        min={0}
                        max={5}
                        value={feather}
                        onChange={(event) => setFeather(Number(event.target.value))}
                        className="w-full"
                      />
                    </label>
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                onClick={onGenerate}
                disabled={!canGenerate}
                className="mt-2 w-full rounded-xl bg-slate-900 px-4 py-3 font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-500"
              >
                {isProcessing ? "Processing image..." : "Generate Layered Image"}
              </button>
            </div>
          </aside>

          <div className="hero-fade grid gap-6 md:grid-cols-2">
            <article className="rounded-3xl border border-slate-100/80 bg-white/85 p-4 shadow-[0_24px_70px_-42px_rgba(0,0,0,0.6)] backdrop-blur-xl md:p-5">
              <h3 className="font-display text-lg text-slate-900">Uploaded</h3>
              <div className="relative mt-3 aspect-[4/5] overflow-hidden rounded-2xl bg-slate-100">
                {sourceUrl ? (
                  <Image
                    src={sourceUrl}
                    alt="Uploaded preview"
                    fill
                    unoptimized
                    sizes="(max-width: 768px) 100vw, 40vw"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center p-6 text-center text-sm text-slate-500">
                    Your image preview appears here.
                  </div>
                )}
              </div>
            </article>

            <article className="rounded-3xl border border-slate-100/80 bg-white/85 p-4 shadow-[0_24px_70px_-42px_rgba(0,0,0,0.6)] backdrop-blur-xl md:p-5">
              <h3 className="font-display text-lg text-slate-900">Result</h3>
              <div className="relative mt-3 aspect-[4/5] overflow-hidden rounded-2xl bg-slate-100">
                {resultUrl ? (
                  <Image
                    src={resultUrl}
                    alt="Layered text result"
                    fill
                    unoptimized
                    sizes="(max-width: 768px) 100vw, 40vw"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center p-6 text-center text-sm text-slate-500">
                    The generated image will appear here.
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center gap-3">
                <a
                  href={downloadReady ? resultUrl ?? undefined : undefined}
                  download="layered-text.png"
                  className="inline-flex rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 disabled:cursor-not-allowed"
                  aria-disabled={!downloadReady}
                >
                  Download PNG
                </a>
                <span className="text-xs text-slate-500">
                  First run can be slower while model files are cached.
                </span>
              </div>
            </article>
          </div>
        </section>

        {error ? (
          <p className="hero-fade rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </p>
        ) : null}
      </main>
    </div>
  );
}
