"use client";
import { CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import type { ModelReport } from "@/lib/model";
import { FW_A, FW_B, OLD_A } from "@/lib/model";
import { PageTitle, SectionLabel, card, usePoll } from "@/components/ui";

const vi = (n: number, d = 2) => (Number.isFinite(n) ? n.toFixed(d).replace(".", ",") : "—");
const sign = (n: number) => (n > 0 ? "+" : "") + vi(n);

export default function ModelPage() {
  const data = usePoll<{ report: ModelReport | null }>("/api/model", 30_000);
  const m = data?.report;

  if (!data) return <PageTitle title="Mô hình hiệu chuẩn SpO₂" sub="Đang tải…" />;
  if (!m)
    return (
      <>
        <PageTitle title="Mô hình hiệu chuẩn SpO₂" sub="Hồi quy tuyến tính từ dữ liệu trang Hiệu chuẩn" />
        <p className={`${card} p-5 text-sm text-slate-500`}>Chưa đủ dữ liệu. Thu ít nhất 3 điểm ở trang Hiệu chuẩn.</p>
      </>
    );

  const gain = Math.round((1 - m.fw.mae / m.old.mae) * 100);

  return (
    <>
      <PageTitle
        title="Mô hình hiệu chuẩn SpO₂"
        sub={`Hồi quy tuyến tính trên ${m.n} điểm đo từ ${m.people} người, so với máy đo SpO₂ tham chiếu`}
      />

      {/* Kết quả chính */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className={`${card} p-5`}>
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Công thức cũ (tài liệu)</p>
          <p className="mt-2 font-mono text-lg font-bold text-slate-700">
            SpO₂ = {OLD_A} − {FW_B}·R
          </p>
          <p className="mt-3 text-sm text-slate-600">
            Sai trung bình <b className="text-2xl text-slate-900">{vi(m.old.mae)}%</b>
          </p>
          <p className="text-xs text-slate-500">Đọc lệch {sign(m.old.bias)}% so với máy tham chiếu</p>
        </div>
        <div className={`${card} border-2 border-brand/40 p-5`}>
          <p className="text-xs font-bold uppercase tracking-wide text-brand">Công thức đã hiệu chuẩn (đang dùng)</p>
          <p className="mt-2 font-mono text-lg font-bold text-slate-900">
            SpO₂ = {vi(FW_A, 1)} − {FW_B}·R
          </p>
          <p className="mt-3 text-sm text-slate-600">
            Sai trung bình <b className="text-2xl text-slate-900">{vi(m.fw.mae)}%</b>
          </p>
          <p className="text-xs text-slate-500">
            Giảm khoảng {gain}% sai số · kiểm tra bỏ từng người: {vi(m.intercept.losoMae)}%
          </p>
        </div>
        <div className={`${card} p-5`}>
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Nhịp mạch (PR)</p>
          {m.pr ? (
            <>
              <p className="mt-2 text-sm text-slate-600">
                Sai trung bình <b className="text-2xl text-slate-900">{vi(m.pr.mae)} bpm</b>
              </p>
              <p className="text-xs text-slate-500">
                Lệch {sign(m.pr.bias)} bpm · {m.pr.n} điểm có PR tham chiếu
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-slate-500">Chưa có PR tham chiếu.</p>
          )}
        </div>
      </div>

      <SectionLabel>Điểm đo và đường hồi quy</SectionLabel>
      <section className={`${card} p-4 sm:p-5`}>
        <ScatterWithLines m={m} />
        <p className="mt-2 text-xs text-slate-500">
          Mỗi chấm là một điểm đo: trục ngang là tỉ số R của thiết bị, trục dọc là SpO₂ đọc trên máy tham chiếu (số nguyên nên các chấm xếp
          thành hàng). Đường nét đứt là công thức cũ, đường liền là công thức đã hiệu chuẩn.
        </p>
      </section>

      <SectionLabel>So sánh các mô hình</SectionLabel>
      <section className={`${card} overflow-x-auto p-4 sm:p-5`}>
        <table className="w-full min-w-[620px] text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs font-bold uppercase tracking-wide text-slate-500">
              <th className="py-2 pr-3">Mô hình</th>
              <th className="pr-3">Công thức</th>
              <th className="pr-3 text-right">MAE</th>
              <th className="pr-3 text-right">RMSE</th>
              <th className="pr-3 text-right">Lệch</th>
              <th className="text-right">Bỏ từng người (MAE)</th>
            </tr>
          </thead>
          <tbody>
            <Row name="Công thức tài liệu" f={`${OLD_A} − ${FW_B}·R`} e={m.old} loso={NaN} />
            <Row name="Hiệu chỉnh hệ số chặn ✔" f={`${vi(m.intercept.a)} − ${FW_B}·R`} e={m.intercept.err} loso={m.intercept.losoMae} strong />
            <Row name="Hồi quy 2 hệ số" f={`${vi(m.full.a)} ${m.full.b < 0 ? "−" : "+"} ${vi(Math.abs(m.full.b))}·R`} e={m.full.err} loso={m.full.losoMae} />
            <Row name="Luôn đoán bằng trung bình" f={`${vi(m.baseline.mean)}`} e={m.baseline.err} loso={m.baseline.losoMae} muted />
          </tbody>
        </table>
        <div className="mt-4 space-y-2 text-sm text-slate-600">
          <p>
            <b>Vì sao chọn hiệu chỉnh hệ số chặn:</b> SpO₂ tham chiếu chỉ nằm trong {m.refMin}–{m.refMax}%, tương quan giữa R và SpO₂ chỉ{" "}
            {vi(m.corr)}. Hồi quy 2 hệ số cho độ dốc {vi(m.full.b)} (tài liệu khoảng −25) và khi kiểm tra bỏ từng người không tốt hơn việc
            luôn đoán bằng trung bình, nghĩa là dữ liệu chưa đủ để học độ dốc. Hệ số chặn thì ổn định: bỏ lần lượt từng người, giá trị chỉ
            dao động {vi(Math.min(...m.intercept.losoA.map((x) => x.a)))}–{vi(Math.max(...m.intercept.losoA.map((x) => x.a)))}.
          </p>
          <p className="text-xs text-slate-500">
            MAE: sai số tuyệt đối trung bình. RMSE: căn trung bình bình phương sai số. Lệch: trung bình (thiết bị − tham chiếu). “Bỏ từng
            người”: học trên các người còn lại, kiểm tra trên người bị bỏ ra.
          </p>
        </div>
      </section>

      <SectionLabel>Theo từng người</SectionLabel>
      <section className={`${card} overflow-x-auto p-4 sm:p-5`}>
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs font-bold uppercase tracking-wide text-slate-500">
              <th className="py-2 pr-3">Người đo</th>
              <th className="pr-3 text-right">Số điểm</th>
              <th className="pr-3 text-right">SpO₂ tham chiếu TB</th>
              <th className="pr-3 text-right">R trung bình</th>
              <th className="pr-3 text-right">Lệch (cũ)</th>
              <th className="text-right">Lệch (đã hiệu chuẩn)</th>
            </tr>
          </thead>
          <tbody>
            {m.bySubject.map((s) => (
              <tr key={s.subject} className="border-b border-slate-100">
                <td className="py-2 pr-3 font-semibold">{s.subject}</td>
                <td className="pr-3 text-right">{s.n}</td>
                <td className="pr-3 text-right">{vi(s.refMean, 1)}</td>
                <td className="pr-3 text-right tabular-nums">{vi(s.rMean, 3)}</td>
                <td className="pr-3 text-right">{sign(s.biasOld)}</td>
                <td className="text-right font-semibold">{sign(s.biasFw)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <SectionLabel>Giới hạn</SectionLabel>
      <section className={`${card} p-5 text-sm text-slate-600`}>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Chỉ kiểm chứng trong khoảng SpO₂ {m.refMin}–{m.refMax}% trên {m.people} người khỏe mạnh; ngoài khoảng này độ chính xác chưa được kiểm
            chứng.
          </li>
          <li>Hệ số góc 25 giữ theo tài liệu vì dữ liệu không đủ rộng để ước lượng.</li>
          <li>Máy tham chiếu là máy đo mua sẵn, bản thân có sai số (thường khoảng ±2%), nên kết quả là mức khớp với máy tham chiếu.</li>
          <li>Các điểm lưu cách nhau dưới 15 giây dùng chung một phần số đo, nên số điểm độc lập thực tế ít hơn {m.n}.</li>
        </ul>
      </section>
    </>
  );
}

function Row({ name, f, e, loso, strong, muted }: { name: string; f: string; e: { mae: number; rmse: number; bias: number }; loso: number; strong?: boolean; muted?: boolean }) {
  return (
    <tr className={`border-b border-slate-100 ${strong ? "bg-blue-50/60 font-semibold" : ""} ${muted ? "text-slate-500" : ""}`}>
      <td className="py-2 pr-3">{name}</td>
      <td className="pr-3 font-mono text-xs">{f}</td>
      <td className="pr-3 text-right">{vi(e.mae)}%</td>
      <td className="pr-3 text-right">{vi(e.rmse)}%</td>
      <td className="pr-3 text-right">{sign(e.bias)}%</td>
      <td className="text-right">{Number.isFinite(loso) ? `${vi(loso)}%` : "—"}</td>
    </tr>
  );
}

function ScatterWithLines({ m }: { m: ModelReport }) {
  const x0 = Math.floor((m.rMin - 0.02) * 100) / 100, x1 = Math.ceil((m.rMax + 0.02) * 100) / 100;
  const clamp = (v: number) => Math.min(100, Math.max(70, v));
  const line = (a: number) => [x0, x1].map((r) => ({ r, y: clamp(a - FW_B * r) }));
  // Đường giữ b = 25 nên bị chặn ở 100 -> thêm điểm gãy cho đúng hình
  const withKnee = (a: number) => {
    const knee = (a - 100) / FW_B;
    const pts = knee > x0 && knee < x1 ? [{ r: x0, y: 100 }, { r: knee, y: 100 }, { r: x1, y: clamp(a - FW_B * x1) }] : line(a);
    return pts;
  };
  const yMin = Math.min(m.refMin, clamp(FW_A - FW_B * x1), clamp(OLD_A - FW_B * x1)) - 1;

  return (
    <div className="h-80">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart margin={{ top: 8, right: 16, bottom: 16, left: 0 }}>
          <CartesianGrid stroke="#e2e8f0" />
          <XAxis
            dataKey="r"
            type="number"
            domain={[x0, x1]}
            tickFormatter={(v) => vi(v, 2)}
            tick={{ fill: "#475569", fontSize: 12 }}
            label={{ value: "Tỉ số R của thiết bị", position: "insideBottom", offset: -8, fill: "#475569", fontSize: 12 }}
          />
          <YAxis
            dataKey="y"
            type="number"
            domain={[Math.floor(yMin), 101]}
            allowDecimals={false}
            tick={{ fill: "#475569", fontSize: 12 }}
            label={{ value: "SpO₂ (%)", angle: -90, position: "insideLeft", fill: "#475569", fontSize: 12 }}
          />
          <Tooltip
            formatter={(v, k) => (k === "r" ? [vi(Number(v), 3), "R"] : [`${vi(Number(v), 1)}%`, "SpO₂"])}
            labelFormatter={() => ""}
            contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0" }}
          />
          <Legend verticalAlign="top" height={32} wrapperStyle={{ fontSize: 12, color: "#334155" }} />
          <Scatter
            name="Điểm đo (SpO₂ máy tham chiếu)"
            data={m.points.map((p) => ({ r: p.r, y: p.ref }))}
            fill="#64748b"
            fillOpacity={0.55}
            isAnimationActive={false}
          />
          <Line
            name={`Công thức cũ ${OLD_A} − ${FW_B}R`}
            data={withKnee(OLD_A)}
            dataKey="y"
            stroke="#94a3b8"
            strokeWidth={2}
            strokeDasharray="6 4"
            dot={false}
            isAnimationActive={false}
          />
          <Line
            name={`Đã hiệu chuẩn ${vi(FW_A, 1)} − ${FW_B}R`}
            data={withKnee(FW_A)}
            dataKey="y"
            stroke="#2f6bff"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
