"use client";

import Image from "next/image";
import { useEffect, useState, useTransition } from "react";
import {
  discardDraftCaptions,
  generateDraftCaptions,
  publishDraftCaptions,
  regenerateDraftCaptions,
  type DraftPost,
} from "./actions";

// Redraw the photo at most 1600px wide as a JPEG. This keeps uploads small
// and drops embedded metadata such as the phone's GPS location.
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("encode")), "image/jpeg", 0.85));
}

export function CreateForm({ theme }: { theme: string }) {
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [hint, setHint] = useState("");
  const [draft, setDraft] = useState<DraftPost | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<"generate" | "regenerate" | "publish" | "discard" | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function choose(file: File | undefined) {
    setPhoto(null);
    setPreview(null);
    setDraft(null);
    setError(null);
    if (!file) return;
    try {
      const blob = await shrink(file);
      setPhoto(blob);
      setPreview(URL.createObjectURL(blob));
    } catch {
      setError("That photo couldn’t be opened here. Try a JPG or PNG.");
    }
  }

  function handleGenerate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!photo) return setError("Choose a photo first.");
    const form = new FormData();
    form.set("photo", photo, "photo.jpg");
    form.set("hint", hint);
    setError(null);
    setBusyAction("generate");
    startTransition(async () => {
      try {
        const result = await generateDraftCaptions(form);
        if (result.error) setError(result.error);
        else if (result.draft) setDraft(result.draft);
      } finally {
        setBusyAction(null);
      }
    });
  }

  function handleRegenerate() {
    if (!draft) return;
    setError(null);
    setBusyAction("regenerate");
    startTransition(async () => {
      try {
        const result = await regenerateDraftCaptions(draft.generationId, draft.captions);
        if (result.error) setError(result.error);
        else if (result.captions) setDraft((prev) => prev ? { ...prev, captions: result.captions! } : prev);
      } finally {
        setBusyAction(null);
      }
    });
  }

  function handlePublish() {
    if (!draft) return;
    setError(null);
    setBusyAction("publish");
    startTransition(async () => {
      try {
        const result = await publishDraftCaptions(draft.generationId, draft.captions);
        if (result?.error) setError(result.error);
      } finally {
        setBusyAction(null);
      }
    });
  }

  function handleDiscard() {
    if (!draft) return;
    const id = draft.generationId;
    setError(null);
    setBusyAction("discard");
    startTransition(async () => {
      try {
        await discardDraftCaptions(id);
        setDraft(null);
      } finally {
        setBusyAction(null);
      }
    });
  }

  const isBusy = pending || busyAction !== null;

  // Step 2 & 3: Review generated captions, regenerate, or confirm & post to feed.
  if (draft) {
    return (
      <div className="mt-8 space-y-6 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-orange-800">
            Preview · Not posted yet
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">Review your captions</h2>
          <p className="mt-1 text-sm text-stone-600">
            Check the AI’s three captions below. Regenerate for a fresh batch, or confirm to publish to the public feed.
          </p>
        </div>

        {preview && (
          <Image
            unoptimized
            src={preview}
            alt="Your uploaded photo preview"
            width={640}
            height={480}
            className="max-h-80 w-full rounded-xl object-cover"
          />
        )}

        <div className="text-xs font-semibold uppercase tracking-widest text-stone-500">
          Theme: {draft.theme}
          {draft.hint && <span className="ml-2 font-normal normal-case tracking-normal text-stone-600">· “{draft.hint}”</span>}
        </div>

        <ol className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4">
          {draft.captions.map((caption, index) => (
            <li key={`${index}-${caption}`} className="flex items-start gap-3">
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-stone-900 text-xs font-semibold text-white">
                {index + 1}
              </span>
              <p className="text-base leading-snug text-stone-900">{caption}</p>
            </li>
          ))}
        </ol>

        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={isBusy}
            onClick={handlePublish}
            className="cursor-pointer rounded-full bg-stone-900 px-6 py-3 text-sm font-medium text-white hover:bg-stone-800 disabled:opacity-60"
          >
            {busyAction === "publish" ? "Posting to feed…" : "Confirm & Post to Feed"}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleRegenerate}
            className="cursor-pointer rounded-full border border-stone-300 bg-white px-5 py-3 text-sm font-medium text-stone-900 hover:border-stone-900 disabled:opacity-60"
          >
            {busyAction === "regenerate" ? "Regenerating…" : "Regenerate captions"}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleDiscard}
            className="cursor-pointer px-3 py-2 text-sm text-stone-500 underline underline-offset-4 hover:text-stone-900 disabled:opacity-60"
          >
            {busyAction === "discard" ? "Discarding…" : "Cancel / Discard"}
          </button>
        </div>
      </div>
    );
  }

  // Step 1: Select photo + optional context and generate captions (draft only).
  return (
    <form onSubmit={handleGenerate} className="mt-8 space-y-6">
      <label className="block font-medium">Photo
        <input
          name="photo"
          type="file"
          accept="image/*"
          required
          disabled={isBusy}
          onChange={(event) => choose(event.target.files?.[0])}
          className="mt-2 block w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm"
        />
      </label>
      {preview && (
        <Image
          unoptimized
          src={preview}
          alt="The photo you chose"
          width={640}
          height={480}
          className="max-h-80 w-full rounded-2xl object-cover"
        />
      )}
      <label className="block font-medium">Context <span className="font-normal text-stone-500">(optional)</span>
        <input
          name="hint"
          value={hint}
          onChange={(event) => setHint(event.target.value)}
          maxLength={140}
          disabled={isBusy}
          placeholder="e.g. first time on the 1 train"
          className="mt-2 block w-full rounded-xl border border-stone-300 bg-white px-4 py-3"
        />
      </label>
      <p className="text-sm text-stone-500">
        Today’s theme, “{theme},” goes into the prompt. You’ll preview the 3 AI captions and can regenerate them before anything is posted to the public feed.
      </p>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button
        disabled={isBusy || !photo}
        className="cursor-pointer rounded-full bg-stone-900 px-7 py-3 font-medium text-white disabled:opacity-60"
      >
        {busyAction === "generate" ? "Generating captions…" : "Generate captions"}
      </button>
    </form>
  );
}
