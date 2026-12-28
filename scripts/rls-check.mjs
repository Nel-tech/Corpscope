import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

const checks = [];
const fixtures = {
  ppas: [],
  reviews: [],
  questions: [],
  answers: [],
  issues: [],
  reports: [],
  issue_me_toos: [],
  public_submission_events: [],
  admin_actions: [],
};
const checkId = randomUUID();
const visiblePpaId = randomUUID();
const hiddenPpaId = randomUUID();
const visibleQuestionId = randomUUID();
const hiddenQuestionId = randomUUID();
const hiddenQuestionUnderVisiblePpaId = randomUUID();

function parseEnvFile(source) {
  const values = new Map();
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator < 1) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, "").trim();
    }
    values.set(key, value);
  }
  return values;
}

function record(name, passed, detail = "") {
  checks.push({ name, passed });
  console.log(`${passed ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

function safeError(error) {
  return [error?.code, error?.message].filter(Boolean).join(": ").replace(/\s+/g, " ").slice(0, 220);
}

function throwQueryError(error) {
  if (!error) return;
  const failure = new Error(error.message ?? "Supabase query failed");
  failure.code = error.code;
  throw failure;
}

function isPermissionDenied(error) {
  return error?.code === "42501" || /permission denied|not allowed|insufficient privilege/i.test(error?.message ?? "");
}

async function runCheck(name, action) {
  try {
    const passed = await action();
    record(name, passed === true);
    return passed === true;
  } catch (error) {
    record(name, false, safeError(error));
    return false;
  }
}

function makeClient(url, key) {
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { "x-client-info": "corpscope-rls-check" } },
  });
}

async function insertFixture(admin, table, row) {
  const { data, error } = await admin.from(table).insert(row).select("id").single();
  if (error) throw error;
  fixtures[table].push(data.id ?? row.id);
  return data.id ?? row.id;
}

async function createFixtures(admin) {
  const timestamp = Date.now();
  const ppa = (id, status, suffix) => ({
    id,
    name: `Corpscope RLS ${checkId} ${suffix}`,
    normalized_name: `corpscope rls ${checkId} ${suffix}`,
    state: "Test State",
    lga: "Test LGA",
    category: "other",
    status,
  });
  for (const [id, status, suffix] of [
    [visiblePpaId, "visible", "visible"],
    [hiddenPpaId, "hidden", "hidden"],
  ]) {
    const { error } = await admin.from("ppas").insert(ppa(id, status, suffix));
    if (error) throw error;
    fixtures.ppas.push(id);
  }

  const visibleReviewId = await insertFixture(admin, "reviews", {
    id: randomUUID(), ppa_id: visiblePpaId, rating: 4, tags: [], body: "Visible test review.",
    batch: null, status: "visible", report_count: 0, ip_hash: `${checkId}-review-ip`,
    delete_token_hash: `${checkId}-review-token`, display_name: `RLS Review ${checkId}`, me_too_count: 0,
  });
  const hiddenReviewId = await insertFixture(admin, "reviews", {
    id: randomUUID(), ppa_id: hiddenPpaId, rating: 3, tags: [], body: "Hidden parent test review.",
    batch: null, status: "visible", report_count: 0, ip_hash: `${checkId}-hidden-review-ip`,
    delete_token_hash: `${checkId}-hidden-review-token`, display_name: `RLS Hidden Review ${checkId}`, me_too_count: 0,
  });
  const { error: visibleQuestionError } = await admin.from("questions").insert({
    id: visibleQuestionId, ppa_id: visiblePpaId, body: "Visible test question.",
    status: "visible", report_count: 0, ip_hash: `${checkId}-question-ip`,
    delete_token_hash: `${checkId}-question-token`, display_name: `RLS Question ${checkId}`,
  });
  if (visibleQuestionError) throw visibleQuestionError;
  fixtures.questions.push(visibleQuestionId);
  const { error: hiddenQuestionError } = await admin.from("questions").insert({
    id: hiddenQuestionId, ppa_id: hiddenPpaId, body: "Hidden parent test question.",
    status: "visible", report_count: 0, ip_hash: `${checkId}-hidden-question-ip`,
    delete_token_hash: `${checkId}-hidden-question-token`, display_name: `RLS Hidden Question ${checkId}`,
  });
  if (hiddenQuestionError) throw hiddenQuestionError;
  fixtures.questions.push(hiddenQuestionId);
  const { error: hiddenQuestionUnderVisiblePpaError } = await admin.from("questions").insert({
    id: hiddenQuestionUnderVisiblePpaId,
    ppa_id: visiblePpaId,
    body: "Hidden question under a visible test PPA.",
    status: "hidden",
    report_count: 0,
    ip_hash: `${checkId}-hidden-question-visible-ppa-ip`,
    delete_token_hash: `${checkId}-hidden-question-visible-ppa-token`,
    display_name: `RLS Hidden Question Visible PPA ${checkId}`,
  });
  if (hiddenQuestionUnderVisiblePpaError) throw hiddenQuestionUnderVisiblePpaError;
  fixtures.questions.push(hiddenQuestionUnderVisiblePpaId);

  const visibleAnswerId = await insertFixture(admin, "answers", {
    id: randomUUID(), question_id: visibleQuestionId, body: "Visible test answer.",
    batch: null, status: "visible", report_count: 0, ip_hash: `${checkId}-answer-ip`,
    delete_token_hash: `${checkId}-answer-token`,
  });
  const hiddenAnswerId = await insertFixture(admin, "answers", {
    id: randomUUID(), question_id: hiddenQuestionId, body: "Hidden parent test answer.",
    batch: null, status: "visible", report_count: 0, ip_hash: `${checkId}-hidden-answer-ip`,
    delete_token_hash: `${checkId}-hidden-answer-token`,
  });
  const hiddenQuestionAnswerId = await insertFixture(admin, "answers", {
    id: randomUUID(), question_id: hiddenQuestionUnderVisiblePpaId, body: "Visible answer under a hidden question.",
    batch: null, status: "visible", report_count: 0, ip_hash: `${checkId}-hidden-question-answer-ip`,
    delete_token_hash: `${checkId}-hidden-question-answer-token`,
  });
  const visibleIssueId = await insertFixture(admin, "issues", {
    id: randomUUID(), ppa_id: visiblePpaId, body: "Visible test issue.", category: "other",
    rating: null, tags: [], status: "visible", report_count: 0, me_too_count: 0,
    issue_status: "ongoing", ip_hash: `${checkId}-issue-ip`,
    delete_token_hash: `${checkId}-issue-token`, display_name: `RLS Issue ${checkId}`,
  });
  const hiddenIssueId = await insertFixture(admin, "issues", {
    id: randomUUID(), ppa_id: hiddenPpaId, body: "Hidden parent test issue.", category: "other",
    rating: null, tags: [], status: "visible", report_count: 0, me_too_count: 0,
    issue_status: "ongoing", ip_hash: `${checkId}-hidden-issue-ip`,
    delete_token_hash: `${checkId}-hidden-issue-token`, display_name: `RLS Hidden Issue ${checkId}`,
  });
  const reportId = await insertFixture(admin, "reports", {
    id: randomUUID(), target_type: "review", target_id: visibleReviewId, ip_hash: `${checkId}-report-ip`,
  });
  const reaction = {
    issue_id: visibleIssueId,
    ip_hash: `${checkId}-reaction-ip`,
  };
  const { data: reactionRow, error: reactionError } = await admin.from("issue_me_toos").insert(reaction).select("issue_id").single();
  if (reactionError) throw reactionError;
  fixtures.issue_me_toos.push({ issue_id: reactionRow.issue_id, ip_hash: reaction.ip_hash });
  const event = {
    id: randomUUID(),
    ip_hash: `${checkId}-event-ip`,
    submission_type: "share",
    created_at: new Date(timestamp).toISOString(),
  };
  let eventError = null;
  const { data: eventRow, error: createEventError } = await admin.from("public_submission_events").insert(event).select("id").single();
  eventError = createEventError;
  if (!eventError) fixtures.public_submission_events.push(eventRow.id);
  const adminAction = {
    id: randomUUID(),
    action: "hide",
    target_type: "review",
    target_id: visibleReviewId,
  };
  const { data: adminActionRow, error: adminActionError } = await admin.from("admin_actions")
    .insert(adminAction).select("id").single();
  if (adminActionError) throw adminActionError;
  fixtures.admin_actions.push(adminActionRow.id);

  return {
    visible: {
      ppa: visiblePpaId, review: visibleReviewId, question: visibleQuestionId,
      answer: visibleAnswerId, issue: visibleIssueId, hiddenQuestionAnswer: hiddenQuestionAnswerId,
    },
    hidden: {
      ppa: hiddenPpaId, review: hiddenReviewId, question: hiddenQuestionId,
      answer: hiddenAnswerId, issue: hiddenIssueId,
    },
    writeTargets: {
      ppas: { id: visiblePpaId, update: { name: `Corpscope RLS changed ${checkId}` }, original: ppa(visiblePpaId, "visible", "visible").name },
      reviews: { id: visibleReviewId, update: { body: "Changed by anon if write protection fails." }, original: "Visible test review." },
      questions: { id: visibleQuestionId, update: { body: "Changed by anon if write protection fails." }, original: "Visible test question." },
      answers: { id: visibleAnswerId, update: { body: "Changed by anon if write protection fails." }, original: "Visible test answer." },
      issues: { id: visibleIssueId, update: { body: "Changed by anon if write protection fails." }, original: "Visible test issue." },
      reports: { id: reportId, update: { ip_hash: `${checkId}-changed-report-ip` }, original: `${checkId}-report-ip` },
      issue_me_toos: { id: visibleIssueId, update: { ip_hash: `${checkId}-changed-reaction-ip` }, original: reaction.ip_hash },
      public_submission_events: { id: event.id, update: { submission_type: "edit" }, original: "share" },
      admin_actions: { id: adminActionRow.id, update: { action: "restore" }, original: "hide" },
    },
    insertPayloads: {
      ppas: ppa(randomUUID(), "visible", "anon-insert"),
      reviews: {
        id: randomUUID(),
        ppa_id: visiblePpaId, rating: 5, tags: [], body: "An anon-insert test review.",
        status: "visible", report_count: 0, ip_hash: `${checkId}-insert-review-ip`,
        delete_token_hash: `${checkId}-insert-review-token`, display_name: `RLS Insert Review ${checkId}`,
      },
      questions: {
        id: randomUUID(),
        ppa_id: visiblePpaId, body: "An anon-insert test question.", status: "visible",
        report_count: 0, ip_hash: `${checkId}-insert-question-ip`,
        delete_token_hash: `${checkId}-insert-question-token`, display_name: `RLS Insert Question ${checkId}`,
      },
      answers: {
        id: randomUUID(),
        question_id: visibleQuestionId, body: "An anon-insert test answer.", status: "visible",
        report_count: 0, ip_hash: `${checkId}-insert-answer-ip`, delete_token_hash: `${checkId}-insert-answer-token`,
      },
      issues: {
        id: randomUUID(),
        ppa_id: visiblePpaId, body: "An anon-insert test issue.", category: "other",
        status: "visible", report_count: 0, me_too_count: 0,
        ip_hash: `${checkId}-insert-issue-ip`, delete_token_hash: `${checkId}-insert-issue-token`,
        display_name: `RLS Insert Issue ${checkId}`,
      },
      reports: { id: randomUUID(), target_type: "review", target_id: visibleReviewId, ip_hash: `${checkId}-insert-report-ip` },
      issue_me_toos: { issue_id: visibleIssueId, ip_hash: `${checkId}-insert-reaction-ip` },
      public_submission_events: { id: randomUUID(), ip_hash: `${checkId}-insert-event-ip`, submission_type: "share" },
      admin_actions: { id: randomUUID(), action: "hide", target_type: "review", target_id: visibleReviewId },
    },
    eventTableAvailable: !eventError,
    eventTableError: eventError,
  };
}

async function cleanup(admin) {
  const errors = [];
  for (const [table, ids] of Object.entries(fixtures)) {
    if (table === "ppas" || ids.length === 0) continue;
    let query = admin.from(table).delete();
    if (table === "issue_me_toos") {
      for (const row of ids) {
        const { error } = await admin.from(table).delete().eq("issue_id", row.issue_id).eq("ip_hash", row.ip_hash);
        if (error) errors.push(`${table}: ${safeError(error)}`);
      }
    } else if (table === "reports") {
      for (const id of ids) {
        const { error } = await query.eq("id", id);
        if (error) errors.push(`${table}: ${safeError(error)}`);
        query = admin.from(table).delete();
      }
    } else {
      const { error } = await query.in("id", ids);
      if (error) errors.push(`${table}: ${safeError(error)}`);
    }
  }
  const { error } = await admin.from("ppas").delete().in("id", fixtures.ppas);
  if (error) errors.push(`ppas: ${safeError(error)}`);
  return errors;
}

async function main() {
  let env;
  try {
    env = parseEnvFile(await readFile(resolve(process.cwd(), ".env.local"), "utf8"));
  } catch {
    record("load .env.local", false, "file is missing or unreadable; no credentials were printed");
    process.exitCode = 1;
    return;
  }

  const url = env.get("NEXT_PUBLIC_SUPABASE_URL");
  const anonKey = env.get("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  const serviceKey = env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) {
    record("load Supabase configuration", false, "set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in .env.local");
    process.exitCode = 1;
    return;
  }

  const anon = makeClient(url, anonKey);
  const admin = makeClient(url, serviceKey);
  let fixtureData;
  try {
    fixtureData = await createFixtures(admin);
    record("create isolated visible and hidden fixtures", true);
  } catch (error) {
    record("create isolated visible and hidden fixtures", false, safeError(error));
    const cleanupErrors = await cleanup(admin);
    for (const message of cleanupErrors) record("fixture cleanup", false, message);
    process.exitCode = 1;
    return;
  }

  for (const table of ["ppas", "reviews", "questions", "answers", "issues", "reports", "admin_actions"]) {
    fixtures[table].push(fixtureData.insertPayloads[table].id);
  }
  fixtures.issue_me_toos.push({
    issue_id: fixtureData.insertPayloads.issue_me_toos.issue_id,
    ip_hash: fixtureData.insertPayloads.issue_me_toos.ip_hash,
  });
  if (fixtureData.eventTableAvailable) fixtures.public_submission_events.push(fixtureData.insertPayloads.public_submission_events.id);

  record("public_submission_events table exists", fixtureData.eventTableAvailable, fixtureData.eventTableError ? safeError(fixtureData.eventTableError) : "");
  const visibleTableChecks = [
    ["ppas", "id", fixtureData.visible.ppa],
    ["reviews", "id", fixtureData.visible.review],
    ["questions", "id", fixtureData.visible.question],
    ["answers", "id", fixtureData.visible.answer],
    ["issues", "id", fixtureData.visible.issue],
  ];

  for (const [table, idColumn, id] of visibleTableChecks) {
    await runCheck(`anon reads visible ${table}`, async () => {
      const { data, error } = await anon.from(table).select("id,status").eq(idColumn, id);
      throwQueryError(error);
      return data?.length === 1 && data[0].status === "visible";
    });
  }

  await runCheck("anon cannot read a hidden test PPA", async () => {
    const { data, error } = await anon.from("ppas").select("id").eq("id", fixtureData.hidden.ppa);
    throwQueryError(error);
    return data?.length === 0;
  });

  for (const [table, idColumn, id] of [
    ["reviews", "id", fixtureData.hidden.review],
    ["questions", "id", fixtureData.hidden.question],
    ["issues", "id", fixtureData.hidden.issue],
    ["answers", "id", fixtureData.hidden.answer],
  ]) {
    await runCheck(`anon cannot read ${table} under hidden parent`, async () => {
      const { data, error } = await anon.from(table).select("id").eq(idColumn, id);
      throwQueryError(error);
      return data?.length === 0;
    });
  }
  await runCheck("anon cannot read answers under a hidden question", async () => {
    const { data, error } = await anon.from("answers").select("id").eq("id", fixtureData.visible.hiddenQuestionAnswer);
    throwQueryError(error);
    return data?.length === 0;
  });

  for (const table of ["reports", "issue_me_toos", "admin_actions"]) {
    await runCheck(`anon cannot read ${table}`, async () => {
      let query = anon.from(table).select("*").limit(1);
      if (table === "admin_actions") query = query.eq("id", fixtureData.insertPayloads.admin_actions.id);
      const { data, error } = await query;
      if (error) {
        if (isPermissionDenied(error)) return true;
        throwQueryError(error);
      }
      return data?.length === 0;
    });
  }

  for (const table of ["reviews", "questions", "answers", "issues"]) {
    await runCheck(`anon cannot read ${table} IP or delete-token hashes`, async () => {
      const visibleId = fixtureData.visible[table === "reviews" ? "review" : table === "questions" ? "question" : table === "answers" ? "answer" : "issue"];
      const { data, error } = await anon.from(table).select("ip_hash,delete_token_hash").eq("id", visibleId);
      if (error) {
        if (isPermissionDenied(error)) return true;
        throwQueryError(error);
      }
      return false;
    });
  }

  const writeTables = ["ppas", "reviews", "questions", "answers", "issues", "reports", "issue_me_toos", "admin_actions"];
  if (fixtureData.eventTableAvailable) writeTables.push("public_submission_events");
  for (const table of writeTables) {
    await runCheck(`anon cannot insert into ${table}`, async () => {
      const { data, error } = await anon.from(table).insert(fixtureData.insertPayloads[table]).select("*");
      if (error) {
        if (isPermissionDenied(error)) return true;
        throwQueryError(error);
      }
      if (data?.length) return false;
      const payload = fixtureData.insertPayloads[table];
      let verify = admin.from(table).select("id");
      verify = table === "issue_me_toos"
        ? verify.eq("issue_id", payload.issue_id).eq("ip_hash", payload.ip_hash)
        : verify.eq("id", payload.id);
      const { data: inserted, error: verifyError } = await verify;
      throwQueryError(verifyError);
      return inserted?.length === 0;
    });

    if (!fixtureData.eventTableAvailable && table === "public_submission_events") continue;
    const target = fixtureData.writeTargets[table];
    await runCheck(`anon cannot update ${table}`, async () => {
      let query = anon.from(table).update(target.update);
      query = table === "issue_me_toos"
        ? query.eq("issue_id", target.id).eq("ip_hash", `${checkId}-reaction-ip`)
        : query.eq("id", target.id);
      const { data, error } = await query.select("*");
      if (error) {
        if (isPermissionDenied(error)) return true;
        throwQueryError(error);
      }
      if (data?.length) return false;
      const column = table === "ppas" ? "name" : table === "issues" ? "body" : table === "reviews" || table === "questions" || table === "answers" ? "body" : table === "reports" ? "ip_hash" : table === "issue_me_toos" ? "ip_hash" : table === "admin_actions" ? "action" : "submission_type";
      let verifyUpdate = admin.from(table).select(column);
      verifyUpdate = table === "issue_me_toos"
        ? verifyUpdate.eq("issue_id", target.id).eq("ip_hash", target.original)
        : verifyUpdate.eq("id", target.id);
      const { data: unchanged, error: readError } = await verifyUpdate.maybeSingle();
      if (readError) throw readError;
      const value = unchanged?.[column];
      return value === target.original || (Array.isArray(value) && JSON.stringify(value) === JSON.stringify(target.original));
    });

    await runCheck(`anon cannot delete from ${table}`, async () => {
      let query = anon.from(table).delete();
      query = table === "issue_me_toos"
        ? query.eq("issue_id", target.id).eq("ip_hash", `${checkId}-reaction-ip`)
        : query.eq("id", target.id);
      const { data, error } = await query.select("*");
      if (error) {
        if (isPermissionDenied(error)) return true;
        throwQueryError(error);
      }
      if (data?.length) return false;
      let verifyDelete = admin.from(table).select("*");
      verifyDelete = table === "issue_me_toos"
        ? verifyDelete.eq("issue_id", target.id).eq("ip_hash", target.original)
        : verifyDelete.eq("id", target.id);
      const { data: stillExists, error: readError } = await verifyDelete.limit(1);
      throwQueryError(readError);
      return stillExists?.length === 1;
    });
  }

  const rpcChecks = [
    ["claim_public_submission", { visitor_hash: `${checkId}-anon-rpc`, submission_type: "invalid_probe" }],
    ["release_public_submission", { event_id: randomUUID() }],
    ["record_feed_me_too", { target_type: "review", target_id: randomUUID(), visitor_hash: `${checkId}-anon-reaction` }],
    ["record_public_report", { target_type: "review", target_id: randomUUID(), visitor_hash: `${checkId}-anon-report` }],
    ["delete_public_item", { target_type: "review", target_id: randomUUID(), token_hash: `${checkId}-invalid-token` }],
    ["edit_public_item", { target_type: "review", target_id: randomUUID(), token_hash: `${checkId}-invalid-token`, changes: { body: "No edit should be allowed." } }],
    ["claim_admin_login_attempt", { visitor_hash: `${checkId}-anon-admin-login` }],
    ["moderate_public_item", { action_type: "hide", target_type: "review", target_id: randomUUID() }],
    ["record_public_report", { target_type: "review", target_id: randomUUID(), visitor_hash: `${checkId}-anon-report`, report_reason: "probe" }],
    ["create_public_review_with_ppa", {
      selected_ppa_id: randomUUID(),
      new_ppa_name: null,
      new_ppa_normalized_name: null,
      new_ppa_state: null,
      new_ppa_lga: null,
      new_ppa_town_area: null,
      new_ppa_category: null,
      confirm_new_ppa: false,
      review_rating: 5,
      review_tags: [],
      review_body: "Anonymous privilege probe with enough text to pass basic review validation.",
      review_batch: null,
      visitor_hash: `${checkId}-anon-share`,
      token_hash: `${checkId}-anon-share-token`,
      review_display_name: "Anonymous probe",
    }],
  ];
  for (const [functionName, args] of rpcChecks) {
    await runCheck(`anon cannot call ${functionName}`, async () => {
      const { error } = await anon.rpc(functionName, args);
      if (!error) return false;
      if (isPermissionDenied(error)) return true;
      throwQueryError(error);
      return false;
    });
  }

  const cleanupErrors = await cleanup(admin);
  record("delete all test fixtures", cleanupErrors.length === 0, cleanupErrors.join("; "));
  if (checks.some((check) => !check.passed)) process.exitCode = 1;
}

await main();
