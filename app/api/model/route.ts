import { store } from "@/lib/store";
import { analyze } from "@/lib/model";

// Kết quả hiệu chuẩn SpO₂ tính lại từ data/calibration.ndjson mỗi lần gọi.
export async function GET() {
  return Response.json({ report: analyze(await store.listCalPoints()) });
}
