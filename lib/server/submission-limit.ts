import type { SupabaseClient } from "@supabase/supabase-js";

export type SubmissionType = "share" | "qna" | "ppa" | "report" | "reaction" | "edit" | "delete";

export type SubmissionSlot =
  | { accepted: true; eventId: string }
  | { accepted: false; eventId: null };

export async function claimSubmissionSlot(
  supabase: SupabaseClient,
  visitorHash: string,
  submissionType: SubmissionType,
): Promise<SubmissionSlot> {
  const { data, error } = await supabase.rpc("claim_public_submission", {
    visitor_hash: visitorHash,
    submission_type: submissionType,
  });
  if (error) throw error;

  const result = Array.isArray(data) ? data[0] : data;
  if (typeof result?.accepted !== "boolean") {
    throw new Error("Submission limit service returned an invalid response");
  }
  if (!result.accepted) return { accepted: false, eventId: null };
  if (typeof result.event_id !== "string") throw new Error("Submission limit service did not return its reservation ID");
  return { accepted: true, eventId: result.event_id };
}

export async function releaseSubmissionSlot(supabase: SupabaseClient, eventId: string) {
  const { error } = await supabase.rpc("release_public_submission", { event_id: eventId });
  if (error) throw error;
}
