// Phân tích hiệu chuẩn SpO₂ từ các điểm đã thu (thuần, không đọc file).
import type { CalPoint } from "./store";

/** Hệ số đang nạp trong firmware: SpO₂ = FW_A − FW_B·R */
export const FW_A = 108.9;
export const FW_B = 25;
export const OLD_A = 110;

type Err = { mae: number; rmse: number; bias: number };
export type ModelReport = {
  n: number;
  people: number;
  refMin: number;
  refMax: number;
  rMin: number;
  rMax: number;
  corr: number; // tương quan Pearson R – SpO₂ tham chiếu
  old: Err; // 110 − 25R
  fw: Err; // hệ số đang dùng trong firmware
  intercept: { a: number; err: Err; losoMae: number; losoA: { subject: string; a: number }[] }; // học hệ số chặn, giữ b = 25
  full: { a: number; b: number; err: Err; losoMae: number }; // hồi quy 2 hệ số
  baseline: { mean: number; err: Err; losoMae: number }; // luôn đoán bằng trung bình
  bySubject: { subject: string; n: number; refMean: number; rMean: number; biasOld: number; biasFw: number }[];
  pr: { n: number; mae: number; bias: number } | null;
  points: { r: number; ref: number; subject: string }[];
};

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const clamp = (v: number) => Math.min(100, Math.max(70, v));
const r2 = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

function errors(pred: number[], ref: number[]): Err {
  const d = pred.map((p, i) => p - ref[i]);
  return { mae: r2(mean(d.map(Math.abs))), rmse: r2(Math.sqrt(mean(d.map((x) => x * x)))), bias: r2(mean(d)) };
}

function fitLine(x: number[], y: number[]) {
  const mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0;
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
  }
  const b = sxx ? sxy / sxx : 0;
  return { a: my - b * mx, b }; // y = a + b·x
}

function pearson(x: number[], y: number[]) {
  const mx = mean(x), my = mean(y);
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < x.length; i++) {
    a += (x[i] - mx) * (y[i] - my);
    b += (x[i] - mx) ** 2;
    c += (y[i] - my) ** 2;
  }
  return b && c ? a / Math.sqrt(b * c) : 0;
}

export function analyze(points: CalPoint[]): ModelReport | null {
  if (points.length < 3) return null;
  const key = (p: CalPoint) => p.subject.trim().toLowerCase();
  const subjects = [...new Set(points.map(key))];
  const R = points.map((p) => p.r), ref = points.map((p) => p.ref_spo2);

  const interceptA = (ps: CalPoint[]) => mean(ps.map((p) => p.ref_spo2 + FW_B * p.r));
  const a1 = interceptA(points);
  const full = fitLine(R, ref);

  // Kiểm tra chéo bỏ từng người (leave-one-subject-out)
  const loso = { intercept: [] as number[], full: [] as number[], baseline: [] as number[] };
  const losoA: { subject: string; a: number }[] = [];
  if (subjects.length >= 2) {
    for (const s of subjects) {
      const tr = points.filter((p) => key(p) !== s), te = points.filter((p) => key(p) === s);
      const a = interceptA(tr), f = fitLine(tr.map((p) => p.r), tr.map((p) => p.ref_spo2)), m = mean(tr.map((p) => p.ref_spo2));
      losoA.push({ subject: te[0].subject, a: r2(a) });
      for (const p of te) {
        loso.intercept.push(Math.abs(clamp(a - FW_B * p.r) - p.ref_spo2));
        loso.full.push(Math.abs(clamp(f.a + f.b * p.r) - p.ref_spo2));
        loso.baseline.push(Math.abs(m - p.ref_spo2));
      }
    }
  }
  const losoMae = (xs: number[]) => (xs.length ? r2(mean(xs)) : NaN);
  const refMean = mean(ref);
  const withPr = points.filter((p) => p.ref_pr != null);

  return {
    n: points.length,
    people: subjects.length,
    refMin: Math.min(...ref),
    refMax: Math.max(...ref),
    rMin: r2(Math.min(...R), 3),
    rMax: r2(Math.max(...R), 3),
    corr: r2(pearson(R, ref)),
    old: errors(R.map((r) => clamp(OLD_A - FW_B * r)), ref),
    fw: errors(R.map((r) => clamp(FW_A - FW_B * r)), ref),
    intercept: { a: r2(a1), err: errors(R.map((r) => clamp(a1 - FW_B * r)), ref), losoMae: losoMae(loso.intercept), losoA },
    full: { a: r2(full.a), b: r2(full.b), err: errors(R.map((r) => clamp(full.a + full.b * r)), ref), losoMae: losoMae(loso.full) },
    baseline: { mean: r2(refMean), err: errors(ref.map(() => refMean), ref), losoMae: losoMae(loso.baseline) },
    bySubject: subjects.map((s) => {
      const ps = points.filter((p) => key(p) === s);
      const rs = ps.map((p) => p.r), rf = ps.map((p) => p.ref_spo2);
      return {
        subject: ps[0].subject,
        n: ps.length,
        refMean: r2(mean(rf), 1),
        rMean: r2(mean(rs), 3),
        biasOld: r2(mean(ps.map((p) => clamp(OLD_A - FW_B * p.r) - p.ref_spo2))),
        biasFw: r2(mean(ps.map((p) => clamp(FW_A - FW_B * p.r) - p.ref_spo2))),
      };
    }),
    pr: withPr.length
      ? { n: withPr.length, mae: r2(mean(withPr.map((p) => Math.abs(p.dev_pr - p.ref_pr!)))), bias: r2(mean(withPr.map((p) => p.dev_pr - p.ref_pr!))) }
      : null,
    points: points.map((p) => ({ r: p.r, ref: p.ref_spo2, subject: p.subject })),
  };
}
