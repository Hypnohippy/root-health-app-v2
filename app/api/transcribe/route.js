import { isIntroducerDeployment } from "../../../lib/introducerRestrictedActions.server.js";
import { beginIntroducerPlaybookAi, finishIntroducerPlaybookAi, IntroducerAiBudgetError } from "../../../lib/introducerPlaybookAiBudget.server.js";
export const runtime = "nodejs";

export async function POST(req) {
  let introducerAi = null;
  let providerSucceeded = false;
  try {
    const introducer = isIntroducerDeployment(process.env);
    const incomingForm = await req.formData();

    const audio = incomingForm.get("audio");

    if (introducer && (incomingForm.get("purpose") !== "playbook_review" ||
      !req.headers.get("authorization")?.startsWith("Bearer "))) {
      return Response.json({ ok: false, error: "This recorded voice feature requires authorised Playbook access." }, { status: 403 });
    }
    if (!audio) {
      return Response.json(
        {
          ok: false,
          error: "No audio recording was received.",
        },
        {
          status: 400,
        }
      );
    }

    if (
      typeof audio.arrayBuffer !== "function"
    ) {
      return Response.json(
        {
          ok: false,
          error: "The uploaded recording was invalid.",
        },
        {
          status: 400,
        }
      );
    }

    if (introducer) {
      // Reject oversized recordings before making a billable budget reservation.
      if (audio.size > 2_000_000) {
        return Response.json({ ok: false, error: "Demo recordings must be shorter than the allowed audio size." }, { status: 413 });
      }
      introducerAi = await beginIntroducerPlaybookAi({ request: req, kind: "playbook_transcription" });
    }
    const apiKey = introducer ? introducerAi?.apiKey : process.env.OPENAI_API_KEY;

    if (!apiKey) {
      return Response.json(
        {
          ok: false,
          error: "OpenAI key missing.",
        },
        {
          status: 500,
        }
      );
    }

    /*
     * ROOT DICTATION
     *
     * This route is deliberately separate from
     * Voice Coach and HR Coach.
     *
     * It only converts recorded speech into text.
     */

    const openAIForm = new FormData();

    openAIForm.append(
      "file",
      audio,
      audio.name || "root-dictation.webm"
    );

    openAIForm.append(
      "model",
      "gpt-4o-mini-transcribe"
    );

    openAIForm.append(
      "language",
      "en"
    );

    openAIForm.append(
      "prompt",
      [
        "Transcribe natural British English accurately.",
        "Preserve the speaker's meaning and wording.",
        "The recording may contain wellbeing reflections,",
        "journal entries, food names, prices, shopping lists,",
        "medical terms, workplace language,",
        "and instructions for editing a Root Health Playbook.",
        "Do not summarise or rewrite the speaker.",
      ].join(" ")
    );

    const response = await fetch(
      "https://api.openai.com/v1/audio/transcriptions",
      {
        method: "POST",
        headers: {
          Authorization:
            "Bearer " + apiKey,
        },
        body: openAIForm,
      }
    );

    if (!response.ok) {
      const errorText =
        await response.text();

      console.error(
        "ROOT TRANSCRIPTION ERROR:",
        errorText
      );

      return Response.json(
        {
          ok: false,
          error:
            "Root could not transcribe that recording.",
        },
        {
          status: 500,
        }
      );
    }

    const data = await response.json();
    providerSucceeded = true;

    const text =
      typeof data?.text === "string"
        ? data.text.trim()
        : "";

    if (!text) {
      return Response.json(
        {
          ok: false,
          error:
            "Root could not hear enough speech to create a transcript.",
        },
        {
          status: 422,
        }
      );
    }

    return Response.json({
      ok: true,
      text,
    });
  } catch (error) {
    if (!isIntroducerDeployment(process.env)) console.error("ROOT DICTATION ROUTE ERROR:", error);
    else console.error("INTRODUCER_PLAYBOOK_DICTATION_FAILED");

    if (isIntroducerDeployment(process.env) && error instanceof IntroducerAiBudgetError) {
      return Response.json({ ok: false, error: error.publicMessage, code: error.code }, { status: error.status });
    }

    return Response.json(
      {
        ok: false,
        error:
          error?.message ||
          "Root transcription failed.",
      },
      {
        status: 500,
      }
    );
  } finally {
    await finishIntroducerPlaybookAi(introducerAi, providerSucceeded);
  }
}
