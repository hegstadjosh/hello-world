"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { buildPrompt, CAPTION_MODEL, CaptionsPaused, captionPhoto, type ModelAttempt } from "@/lib/captioner";
import { recordModelAttempts, scrub } from "@/lib/model-log";
import { detectImage } from "@/lib/images";
import { todaysTheme } from "@/lib/themes";

export type DraftPost = {
  generationId: string;
  theme: string;
  hint: string;
  captions: string[];
};

export type GenerateDraftResult = {
  draft?: DraftPost;
  error?: string;
};

export type RegenerateResult = {
  captions?: string[];
  error?: string;
};

export type ActionResult = {
  error?: string;
};

export async function generateDraftCaptions(form: FormData): Promise<GenerateDraftResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const photo = form.get("photo");
  const hint = String(form.get("hint") ?? "").trim();
  if (!(photo instanceof File) || photo.size === 0) return { error: "Choose a photo first." };
  if (photo.size > 3 * 1024 * 1024) return { error: "Choose a photo smaller than 3 MB." };
  if (hint.length > 140) return { error: "Keep the context under 140 characters." };
  const bytes = new Uint8Array(await photo.arrayBuffer());
  const image = detectImage(bytes);
  if (!image) return { error: "Choose a JPG, PNG, or WebP photo." };

  // Reserve a pending draft generation first; stays private until confirmed.
  const theme = todaysTheme();
  const prompt = buildPrompt(theme, hint);
  const imagePath = `${user.id}/${crypto.randomUUID()}.${image.extension}`;
  const { data: generation, error: reserveError } = await supabase.from("generations")
    .insert({ image_path: imagePath, prompt, model: CAPTION_MODEL, theme }).select("id").single();
  if (reserveError || !generation) {
    return {
      error: reserveError?.message === "generation_limit"
        ? "That’s five photos today. Come back tomorrow for a new theme."
        : "Your photo couldn’t be saved. Please try again.",
    };
  }

  async function fail(error: string): Promise<GenerateDraftResult> {
    await supabase.from("generations").update({ status: "failed" }).eq("id", generation!.id);
    await supabase.storage.from("snaps").remove([imagePath]);
    return { error };
  }

  const { error: uploadError } = await supabase.storage.from("snaps")
    .upload(imagePath, bytes, { contentType: image.contentType, upsert: false });
  if (uploadError) return fail("Your photo couldn’t be uploaded. Please try again.");

  let captions: string[];
  const attempts: ModelAttempt[] = [];
  try {
    captions = await captionPhoto(bytes, image.contentType, prompt, attempts);
  } catch (error) {
    console.error(`Caption generation failed: ${scrub(error instanceof Error ? error.message : String(error))}`);
    await recordModelAttempts(generation.id, attempts);
    return fail(error instanceof CaptionsPaused
      ? "Caption writing is paused for now. Your photo wasn’t posted; please try again later."
      : "The caption writer is stuck. Please try again in a minute.");
  }
  await recordModelAttempts(generation.id, attempts);
  if (!captions.length) return fail("No captions came back for that photo. Try another one.");

  return {
    draft: {
      generationId: generation.id,
      theme,
      hint,
      captions,
    },
  };
}

export async function regenerateDraftCaptions(generationId: string, previousCaptions: string[]): Promise<RegenerateResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: generation, error: fetchError } = await supabase.from("generations")
    .select("id, image_path, prompt")
    .eq("id", generationId)
    .eq("user_id", user.id)
    .eq("status", "pending")
    .single();
  if (fetchError || !generation) {
    return { error: "This draft is no longer available. Please upload your photo again." };
  }

  const { data: blob, error: downloadError } = await supabase.storage.from("snaps").download(generation.image_path);
  if (downloadError || !blob) {
    return { error: "Couldn’t reload your photo for regeneration. Please try again." };
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  const image = detectImage(bytes);
  if (!image) return { error: "Couldn’t read the uploaded photo." };

  const avoid = previousCaptions
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 3);
  const prompt = avoid.length
    ? `${generation.prompt}\n\nWrite 3 completely fresh captions with different angles and jokes than these previous ones:\n${avoid.map((c) => `- ${c}`).join("\n")}`
    : generation.prompt;

  let captions: string[];
  const attempts: ModelAttempt[] = [];
  try {
    captions = await captionPhoto(bytes, image.contentType, prompt, attempts);
  } catch (error) {
    console.error(`Caption regeneration failed: ${scrub(error instanceof Error ? error.message : String(error))}`);
    await recordModelAttempts(generation.id, attempts);
    return {
      error: error instanceof CaptionsPaused
        ? "Caption writing is paused for now. Please try again later."
        : "Couldn’t regenerate captions right now. Please try again.",
    };
  }
  await recordModelAttempts(generation.id, attempts);
  if (!captions.length) return { error: "No new captions came back. Try regenerating again." };

  return { captions };
}

export async function publishDraftCaptions(generationId: string, rawCaptions: string[]): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const captions = rawCaptions
    .filter((c): c is string => typeof c === "string")
    .map((c) => c.trim().slice(0, 280))
    .filter(Boolean)
    .slice(0, 3);
  if (!captions.length) return { error: "No captions to publish. Try generating again." };

  const { data: generation, error: fetchError } = await supabase.from("generations")
    .select("id")
    .eq("id", generationId)
    .eq("user_id", user.id)
    .eq("status", "pending")
    .single();
  if (fetchError || !generation) {
    return { error: "This draft is no longer available to post." };
  }

  const { error: captionError } = await supabase.from("generated_captions")
    .insert(captions.map((body, index) => ({ generation_id: generation.id, position: index + 1, body })));
  if (captionError) return { error: "Your captions couldn’t be saved. Please try again." };

  const { error: finishError } = await supabase.from("generations")
    .update({ status: "ready" })
    .eq("id", generation.id)
    .eq("status", "pending");
  if (finishError) return { error: "Your post couldn’t be published. Please try again." };

  revalidatePath("/");
  redirect(`/#g-${generation.id}`);
}

export async function discardDraftCaptions(generationId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: generation } = await supabase.from("generations")
    .select("id, image_path")
    .eq("id", generationId)
    .eq("user_id", user.id)
    .eq("status", "pending")
    .single();

  if (generation) {
    await supabase.from("generations").update({ status: "failed" }).eq("id", generation.id).eq("status", "pending");
    await supabase.storage.from("snaps").remove([generation.image_path]);
  }
  return {};
}
