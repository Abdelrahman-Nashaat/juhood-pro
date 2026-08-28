"use client";

import * as React from "react";
import { logError } from "@/lib/observability/log";
// echarts/core + explicit registrations: the app only draws line/scatter/bar/pie, so shipping
// the full ~330KB-gz echarts bundle in every "use client" page was pure dead weight.
import * as echarts from "echarts/core";
import { LineChart, ScatterChart, BarChart, PieChart } from "echarts/charts";
import {
  GridComponent, TooltipComponent, LegendComponent, TitleComponent,
  MarkLineComponent, MarkPointComponent, MarkAreaComponent, ToolboxComponent,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts";

echarts.use([
  LineChart, ScatterChart, BarChart, PieChart,
  GridComponent, TooltipComponent, LegendComponent, TitleComponent,
  MarkLineComponent, MarkPointComponent, MarkAreaComponent, ToolboxComponent,
  SVGRenderer,
]);

// SVG renderer → crisp on screen and in print (the per-test reports embed these).
export function EChart({
  option, height = 340, className,
}: {
  option: EChartsOption;
  height?: number;
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const chartRef = React.useRef<echarts.ECharts | null>(null);
  const [font, setFont] = React.useState<string>();
  // ‏مرجعٌ حتى يقرأه تأثيرُ التركيب (الذي لا يعتمد على شيء) بلا إعادة تركيب.
  const makeScalableRef = React.useRef<(() => void) | null>(null);

  React.useEffect(() => {
    if (!ref.current) return;
    const chart = echarts.init(ref.current, undefined, { renderer: "svg" });
    chartRef.current = chart;
    // echarts measures text itself, so it needs the REAL font — CSS "inherit" breaks
    // measurement (legend/label overlap). Read the computed family and re-measure once
    // webfonts finish loading.
    setFont(getComputedStyle(ref.current).fontFamily);
    let disposed = false;
    document.fonts?.ready.then(() => {
      if (disposed) return;
      setFont(getComputedStyle(ref.current!).fontFamily);
      chart.resize();
      makeScalableRef.current?.();
    });
    const ro = new ResizeObserver(() => { chart.resize(); makeScalableRef.current?.(); });
    ro.observe(ref.current);
    return () => {
      disposed = true;
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  /*
   * ‏**المخطّط يتمدّد مع الورقة — لا يبقى بعرض الشاشة.**
   *
   * ‏echarts يكتب `width`/`height` بالبكسل على الـSVG بحسب عرض الحاوية **لحظة
   * ‏الرسم**. وعند الطباعة تضيق الصفحة إلى ٢١٠مم، فيبقى المخطّط بعرض الشاشة
   * ‏ويُقصّ عند حافّة الورق. و`ResizeObserver` موصولٌ فعلًا، لكنّ ردّه غير متزامن
   * ‏ومسار طباعة Chrome لا ينتظره.
   *
   * ‏رُئي على ورقة حدود أتربرغ المطبوعة: مخطّطُ كازاجراندي مقصوصٌ عند الحافّة —
   * ‏محورُه ينتهي عند 80 بدل 100 وبند «LL=50» في وسيلة الإيضاح مقطوعٌ إلى «LI».
   * ‏والمخطّطُ المنفرد (منحنى الدك) سليم، لأنه بعرض الصفحة أصلًا — فالعطب يظهر حيث
   * ‏يكون المخطّطان في عمودين.
   *
   * ‏والعلاج بـ`viewBox`: يصير الرسم قابلًا للتحجيم كأي صورة متّجهة، فيملأ حاويته
   * ‏مهما تغيّرت — بلا انتظار جافاسكربت.
   */
  const makeScalable = React.useCallback(() => {
    const svg = ref.current?.querySelector("svg");
    if (!svg) return;
    const w = svg.getAttribute("width");
    const h = svg.getAttribute("height");
    if (!w || !h) return;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.removeAttribute("width");
    svg.removeAttribute("height");
    svg.style.width = "100%";
    svg.style.height = "100%";
  }, []);

  React.useEffect(() => {
    chartRef.current?.setOption(font ? { textStyle: { fontFamily: font }, ...option } : option, true);
    makeScalable();
  }, [option, font, makeScalable]);

  React.useEffect(() => { makeScalableRef.current = makeScalable; }, [makeScalable]);

  // Spec §4.3 «export PNG»: the on-screen chart stays SVG (crisp print); the PNG is produced by a
  // throwaway canvas instance, so CanvasRenderer only loads when someone actually clicks download.
  const downloadPng = async () => {
    try {
      const { CanvasRenderer } = await import("echarts/renderers");
      echarts.use([CanvasRenderer]);
      const host = document.createElement("div");
      const w = ref.current?.clientWidth || 640;
      host.style.cssText = `position:fixed;left:-10000px;top:0;width:${w}px;height:${height}px`;
      document.body.appendChild(host);
      const c = echarts.init(host, undefined, { renderer: "canvas" });
      c.setOption({ backgroundColor: "#ffffff", ...(font ? { textStyle: { fontFamily: font } } : {}), ...option });
      const url = c.getDataURL({ type: "png", pixelRatio: 2, backgroundColor: "#ffffff" });
      c.dispose();
      host.remove();
      const a = document.createElement("a");
      a.href = url;
      a.download = "juhood-chart.png";
      a.click();
    } catch (e) {
      logError("chart.png_export_failed", { error: e });
    }
  };

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={downloadPng}
        aria-label="تنزيل المخطط صورة PNG"
        title="تنزيل المخطط صورة PNG"
        className="absolute start-1 top-1 z-10 rounded-md border border-border bg-white/90 p-1.5 text-navy opacity-0 shadow-sm transition hover:bg-muted focus-visible:opacity-100 group-hover:opacity-100 print:hidden"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
        </svg>
      </button>
      {/*
        ‏`direction: ltr` على حاوية المخطّط — والتطبيق كلّه RTL.
        ‏السبب هندسيّ لا ذوقيّ: echarts يرسم بند وسيلة الإيضاح [رمز][فجوة][مرساة النصّ]
        ‏ويفترض أن النصّ يمتدّ **يمينًا** من مرساته. لكن نصّ SVG يرث `direction` من
        ‏الحاوية، فمع RTL يمتدّ **يسارًا** — أي فوق الرمز نفسه. وهذا ما طُبع فعلًا على
        ‏ورقة قرص التحميل: «الت⊙ـيل»، الرمز فوق كلمة «التحميل».
        ‏وتوسيع الفجوة لا يُصلحه لأن العطب في الاتجاه لا في المسافة — جرّبتُه فبقي.
        ‏والكلمات العربية نفسها تبقى سليمة: تشكيلها ثنائيّ الاتجاه داخل النصّ الواحد،
        ‏ولا شأن له باتجاه الحاوية.
      */}
      <div ref={ref} dir="ltr" style={{ height }} className={className} />
    </div>
  );
}
