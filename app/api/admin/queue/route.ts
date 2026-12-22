import { NextResponse } from "next/server";
import { z } from "zod";
import { adminJson, requireAdminApi } from "@/lib/server/admin-api";
import { createServiceSupabase } from "@/lib/server/supabase";

const queueQuerySchema = z.object({
  type: z.enum(["all", "ppa", "review", "issue", "question", "answer"]).default("all"),
  status: z.enum(["all", "hidden", "reported"]).default("all"),
  cursor: z.string().max(512).optional(),
}).strict();
const cursorSchema = z.object({
  reportCount: z.number().int().nonnegative(),
  targetType: z.enum(["ppa", "review", "issue", "question", "answer"]),
  targetId: z.string().uuid(),
}).strict();
const queueItemSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(["ppa", "review", "issue", "question", "answer"]),
  text: z.string(),
  ppaId: z.string().uuid().nullable(),
  ppaName: z.string(),
  reportCount: z.number().int().nonnegative(),
  reasons: z.array(z.string()),
  createdAt: z.string(),
  status: z.string(),
}).strict();

type QueueType = z.infer<typeof cursorSchema>["targetType"];
type RawQueueItem = z.infer<typeof queueItemSchema>;
type QueueDbRow = {
  id: string;
  name?: string;
  body?: string;
  ppa_id?: string;
  question_id?: string;
  report_count: number | null;
  created_at: string;
  status: string;
};
const tableFor: Record<QueueType, "ppas" | "reviews" | "issues" | "questions" | "answers"> = {
  ppa: "ppas",
  review: "reviews",
  issue: "issues",
  question: "questions",
  answer: "answers",
};
const types: QueueType[] = ["ppa", "review", "issue", "question", "answer"];

function decodeCursor(value: string | undefined) {
  if (!value) return null;
  try {
    const decoded = Buffer.from(value, "base64url");
    if (decoded.toString("base64url") !== value) return null;
    const parsed = cursorSchema.safeParse(JSON.parse(decoded.toString("utf8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function encodeCursor(item: RawQueueItem) {
  return Buffer.from(JSON.stringify({
    reportCount: item.reportCount,
    targetType: item.type,
    targetId: item.id,
  })).toString("base64url");
}

function afterCursorFilter(type: QueueType, cursor: z.infer<typeof cursorSchema>) {
  const typeOrder = types.indexOf(type);
  const cursorTypeOrder = types.indexOf(cursor.targetType);
  if (typeOrder > cursorTypeOrder) return `report_count.lte.${cursor.reportCount}`;
  if (typeOrder < cursorTypeOrder) return `report_count.lt.${cursor.reportCount}`;
  return `or(report_count.lt.${cursor.reportCount},and(report_count.eq.${cursor.reportCount},id.gt.${cursor.targetId}))`;
}

const selectByType: Record<QueueType, string> = {
  ppa: "id,name,state,lga,status,report_count,created_at",
  review: "id,ppa_id,body,status,report_count,created_at",
  issue: "id,ppa_id,body,status,report_count,created_at",
  question: "id,ppa_id,body,status,report_count,created_at",
  answer: "id,question_id,body,status,report_count,created_at",
};

function orderItems(left: RawQueueItem, right: RawQueueItem) {
  return right.reportCount - left.reportCount
    || types.indexOf(left.type) - types.indexOf(right.type)
    || left.id.localeCompare(right.id);
}

// Returns a cursor-paginated queue without selecting private hashes or report rows' IP hashes.
export async function GET(request: Request) {
  const denied = await requireAdminApi(request);
  if (denied) return denied;
  const url = new URL(request.url);
  const parsed = queueQuerySchema.safeParse({
    type: url.searchParams.get("type") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
    cursor: url.searchParams.get("cursor") ?? undefined,
  });
  if (!parsed.success) return adminJson({ error: "Queue filters are invalid." }, { status: 400 });
  const cursor = decodeCursor(parsed.data.cursor);
  if (parsed.data.cursor && !cursor) return adminJson({ error: "Queue cursor is invalid. Refresh and try again." }, { status: 400 });

  try {
    const supabase = createServiceSupabase();
    const selectedTypes = parsed.data.type === "all" ? types : [parsed.data.type];
    const sourceRows = await Promise.all(selectedTypes.map(async (type) => {
      const table = tableFor[type];
      let query = supabase.from(table).select(selectByType[type]);
      if (parsed.data.status === "hidden") query = query.eq("status", "hidden");
      else if (parsed.data.status === "reported") query = query.gt("report_count", 0);
      if (cursor) {
        const filter = afterCursorFilter(type, cursor);
        const statusFilter = parsed.data.status === "all" ? "or(status.eq.hidden,report_count.gt.0)" : null;
        query = query.or(statusFilter ? `and(${statusFilter},${filter})` : filter);
      } else if (parsed.data.status === "all") {
        query = query.or("status.eq.hidden,report_count.gt.0");
      }
      const { data, error } = await query
        .order("report_count", { ascending: false })
        .order("id", { ascending: true })
        .limit(26)
        .returns<QueueDbRow[]>();
      if (error) throw error;
      return { type, rows: data ?? [] };
    }));

    const ppaIds = new Set<string>();
    const questionIds = new Set<string>();
    for (const { type, rows } of sourceRows) {
      for (const row of rows) {
        if (type === "ppa") continue;
        if (type === "answer") {
          if (!row.question_id) throw new Error("Missing answer question in moderation queue query");
          questionIds.add(row.question_id);
        } else {
          if (!row.ppa_id) throw new Error(`Missing ${type} PPA in moderation queue query`);
          ppaIds.add(row.ppa_id);
        }
      }
    }

    const [ppas, questions] = await Promise.all([
      ppaIds.size ? supabase.from("ppas").select("id,name").in("id", [...ppaIds]) : Promise.resolve({ data: [], error: null }),
      questionIds.size ? supabase.from("questions").select("id,ppa_id").in("id", [...questionIds]) : Promise.resolve({ data: [], error: null }),
    ]);
    if (ppas.error) throw ppas.error;
    if (questions.error) throw questions.error;
    const ppaNameById = new Map((ppas.data ?? []).map((ppa) => [ppa.id, ppa.name]));
    const ppaForQuestion = new Map((questions.data ?? []).map((question) => [question.id, question.ppa_id]));

    const candidates = sourceRows.flatMap(({ type, rows }) => rows.map((row): RawQueueItem => {
      const content = type === "ppa" ? row.name : row.body;
      if (content === undefined) throw new Error(`Missing ${type} text in moderation queue query`);
      if (type !== "ppa" && type !== "answer" && !row.ppa_id) throw new Error(`Missing ${type} PPA in moderation queue query`);
      if (type === "answer" && !row.question_id) throw new Error("Missing answer question in moderation queue query");
      const questionId = row.question_id;
      const ppaId = type === "ppa" ? row.id : type === "answer" ? ppaForQuestion.get(questionId ?? "") ?? null : row.ppa_id ?? null;
      return {
        id: row.id,
        type,
        text: content,
        ppaId,
        ppaName: type === "ppa" ? row.name : ppaId ? ppaNameById.get(ppaId) ?? "PPA unavailable" : "PPA unavailable",
        reportCount: row.report_count ?? 0,
        reasons: [],
        createdAt: row.created_at,
        status: row.status,
      };
    }));
    const ordered = candidates.sort(orderItems);
    const page = ordered.slice(0, 26);
    const targetIdsByType = new Map<QueueType, string[]>();
    for (const item of page.slice(0, 25)) {
      const ids = targetIdsByType.get(item.type) ?? [];
      ids.push(item.id);
      targetIdsByType.set(item.type, ids);
    }
    const reportQueries = [...targetIdsByType.entries()].map(async ([type, ids]) => {
      const { data, error } = await supabase.from("reports").select("target_type,target_id,reason")
        .eq("target_type", type).in("target_id", ids);
      if (error) throw error;
      return data ?? [];
    });
    const reportRows = (await Promise.all(reportQueries)).flat();
    const reasonsByTarget = new Map<string, string[]>();
    for (const report of reportRows) {
      const key = `${report.target_type}:${report.target_id}`;
      const reasons = reasonsByTarget.get(key) ?? [];
      reasons.push(report.reason ?? "Unspecified");
      reasonsByTarget.set(key, reasons);
    }
    const items = page.slice(0, 25).map((item) => ({
      ...item,
      reasons: reasonsByTarget.get(`${item.type}:${item.id}`) ?? [],
    }));
    const checked = z.array(queueItemSchema).safeParse(items);
    if (!checked.success) {
      console.error("Admin queue returned unexpected data", checked.error.message);
      return adminJson({ error: "Queue returned unexpected data." }, { status: 500 });
    }
    return adminJson({
      items: checked.data,
      nextCursor: page.length > 25 ? encodeCursor(items[items.length - 1]) : null,
    });
  } catch (error) {
    console.error("Admin queue query failed", error);
    return adminJson({ error: "Could not load the moderation queue." }, { status: 500 });
  }
}
