import 'dotenv/config';
import express from 'express';
import { createServer as createHttpServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '10mb' }));

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Please check Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// 1. Bilingual Subtitle Translation & Polishing (Myanmar <-> English)
app.post('/api/ai/translate-subtitles', async (req, res) => {
  try {
    const { cues, styleTone = 'cinematic', movieContext = '' } = req.body;
    if (!Array.isArray(cues) || cues.length === 0) {
      return res.status(400).json({ error: 'Subtitle cues array is required.' });
    }

    const ai = getGeminiClient();
    const prompt = `You are a master Myanmar & English cinema subtitle translator and dialogue editor.
Movie Context: ${movieContext || 'Dramatic Feature Film Recut'}
Tone & Register: ${styleTone} (use natural, expressive Myanmar Unicode script — never Zawgyi — and idiomatic cinema English).

For each subtitle cue below, translate and polish both the Myanmar ("textMy") and English ("textEn") lines so they are accurately paired, emotionally resonant, and concise enough for on-screen cinema reading (under 42 characters per line in English, crisp natural phrasing in Myanmar Unicode).

Input Cues:
${JSON.stringify(cues, null, 2)}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING, description: 'Original cue ID' },
              startSec: { type: Type.NUMBER, description: 'Start time in seconds' },
              endSec: { type: Type.NUMBER, description: 'End time in seconds' },
              speaker: { type: Type.STRING, description: 'Character or Narrator name' },
              textMy: { type: Type.STRING, description: 'Polished Myanmar Unicode subtitle text' },
              textEn: { type: Type.STRING, description: 'Polished English subtitle text' },
            },
            required: ['id', 'startSec', 'endSec', 'speaker', 'textMy', 'textEn'],
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '[]').trim());
    return res.json({ cues: parsed });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('AI Translate Subtitles Error:', msg);
    return res.status(500).json({ error: msg });
  }
});

// 2. AI Smart Movie Recut Script & Bilingual Commentary Generator
app.post('/api/ai/generate-recut', async (req, res) => {
  try {
    const { title, genre, synopsis, pacingStyle = 'Fast-Paced Thriller Recap' } = req.body;
    if (!title) {
      return res.status(400).json({ error: 'Movie title is required.' });
    }

    const ai = getGeminiClient();
    const prompt = `You are an award-winning movie recut director and bilingual Myanmar/English scriptwriter.
Create a complete Movie Recut breakdown for:
Title: "${title}"
Genre: "${genre || 'Cinema Drama'}"
Pacing Style: "${pacingStyle}"
Synopsis / Notes: "${synopsis || 'A dramatic story of survival, mystery, and redemption.'}"

Generate:
1. "recutSummaryMy": A compelling 2-3 sentence Myanmar Unicode narration overview for the recut.
2. "recutSummaryEn": A compelling 2-3 sentence English narration overview for the recut.
3. "scenes": Exactly 4 structured timeline scenes (spanning a 24-second highlight reel: 0-6s, 6-12s, 12-18s, 18-24s) with a visual key ("noir", "pagoda", "scifi", or "alley"), title, pacing note, and hook score.
4. "subtitles": Exactly 6 synchronized bilingual (Myanmar Unicode + English) subtitle cues distributed across the 0 to 24 second timeline.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recutSummaryMy: { type: Type.STRING },
            recutSummaryEn: { type: Type.STRING },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  title: { type: Type.STRING },
                  startSec: { type: Type.NUMBER },
                  endSec: { type: Type.NUMBER },
                  visualKey: {
                    type: Type.STRING,
                    description: 'Must be one of: noir, pagoda, scifi, alley',
                  },
                  cameraMotion: {
                    type: Type.STRING,
                    description: 'Must be one of: zoom-in, pan-right, zoom-out, dramatic-push',
                  },
                  aiNote: { type: Type.STRING },
                },
                required: ['id', 'title', 'startSec', 'endSec', 'visualKey', 'cameraMotion', 'aiNote'],
              },
            },
            subtitles: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  startSec: { type: Type.NUMBER },
                  endSec: { type: Type.NUMBER },
                  speaker: { type: Type.STRING },
                  textMy: { type: Type.STRING },
                  textEn: { type: Type.STRING },
                },
                required: ['id', 'startSec', 'endSec', 'speaker', 'textMy', 'textEn'],
              },
            },
          },
          required: ['recutSummaryMy', 'recutSummaryEn', 'scenes', 'subtitles'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('AI Generate Recut Error:', msg);
    return res.status(500).json({ error: msg });
  }
});

// 3. AI Smart Pacing & Hook Optimizer
app.post('/api/ai/analyze-pacing', async (req, res) => {
  try {
    const { title, scenes, subtitles } = req.body;
    const ai = getGeminiClient();
    const prompt = `Analyze this movie recut timeline and bilingual subtitles for audience retention, hook strength, and Myanmar/English subtitle readability.
Project Title: "${title}"
Scenes: ${JSON.stringify(scenes)}
Subtitles: ${JSON.stringify(subtitles)}

Return 3 concrete editing recommendations in both Myanmar Unicode and English, plus a suggested cut adjustment.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            retentionGrade: { type: Type.STRING, description: 'e.g., A+ Cinema Hook' },
            pacingCadence: { type: Type.STRING, description: 'e.g., 4.0s Avg Cut Length' },
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  timecode: { type: Type.STRING },
                  actionTitle: { type: Type.STRING },
                  adviceMy: { type: Type.STRING },
                  adviceEn: { type: Type.STRING },
                },
                required: ['timecode', 'actionTitle', 'adviceMy', 'adviceEn'],
              },
            },
          },
          required: ['retentionGrade', 'pacingCadence', 'recommendations'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('AI Pacing Analysis Error:', msg);
    return res.status(500).json({ error: msg });
  }
});

// 4. AI Copyright-Safe Fair-Use Script Rewriter & Viral Publishing Kit (TikTok / YouTube)
app.post('/api/ai/copyright-safe-kit', async (req, res) => {
  try {
    const { title, genre, subtitles, targetPlatform = 'universal' } = req.body;
    const ai = getGeminiClient();
    const prompt = `You are a YouTube Content ID & TikTok Copyright Compliance Specialist and Viral Movie Recap Producer.
Project Title: "${title}"
Genre: "${genre}"
Target Platform: "${targetPlatform}"
Current Subtitles: ${JSON.stringify(subtitles)}

Perform two tasks:
1. Rewrite each subtitle cue into a 100% transformative "Fair-Use Critical Commentary & Review Narration" in both natural Myanmar Unicode ("textMy") and English ("textEn") so it never triggers verbatim movie script copyright matches while keeping the exact timing and dramatic excitement.
2. Generate a complete Viral Social Media Publishing Kit:
   - "youtubeTitles": 3 high-CTR bilingual/Myanmar-English YouTube titles
   - "tiktokCaption": Engaging TikTok / Reels caption in Myanmar Unicode + English with viral movie recap hashtags
   - "thumbnailHookMy": Short 3-5 word punchy Myanmar Unicode text for the video thumbnail
   - "thumbnailHookEn": Short 3-5 word punchy English text for the video thumbnail
   - "fairUseNotice": Official Section 107 Fair Use copyright disclaimer ready to paste into the YouTube/TikTok description.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            rewrittenSubtitles: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  startSec: { type: Type.NUMBER },
                  endSec: { type: Type.NUMBER },
                  speaker: { type: Type.STRING },
                  textMy: { type: Type.STRING },
                  textEn: { type: Type.STRING },
                },
                required: ['id', 'startSec', 'endSec', 'speaker', 'textMy', 'textEn'],
              },
            },
            youtubeTitles: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            tiktokCaption: { type: Type.STRING },
            thumbnailHookMy: { type: Type.STRING },
            thumbnailHookEn: { type: Type.STRING },
            fairUseNotice: { type: Type.STRING },
          },
          required: [
            'rewrittenSubtitles',
            'youtubeTitles',
            'tiktokCaption',
            'thumbnailHookMy',
            'thumbnailHookEn',
            'fairUseNotice',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('AI Copyright Safe Kit Error:', msg);
    return res.status(500).json({ error: msg });
  }
});

// 5. All-in-One 3-Minute Episode Auto-Splitter & Bilingual Cover Factory
app.post('/api/ai/auto-split-episodes', async (req, res) => {
  try {
    const {
      title,
      genre,
      synopsis,
      episodeCount = 4,
      partDurationMinutes = 3,
    } = req.body;

    const ai = getGeminiClient();
    const prompt = `You are a viral TikTok & YouTube Movie Recap Showrunner.
Split the movie "${title}" (${genre}) into ${episodeCount} sequential episodes of ${partDurationMinutes} minutes each (အပိုင်း ၁, အပိုင်း ၂, အပိုင်း ၃, etc.).
Synopsis / Context: "${synopsis || 'A thrilling mystery and dramatic confrontation.'}"

For each episode part (1 to ${episodeCount}), generate:
- "partNumber": integer 1, 2, 3...
- "partLabelMy": Myanmar episode badge string e.g. "အပိုင်း (၁)", "အပိုင်း (၂)", "အပိုင်း (၃)", "အပိုင်း (၄)"
- "partLabelEn": English episode badge string e.g. "PART 01", "PART 02"
- "episodeTitleMy": Exciting Myanmar Unicode episode title
- "episodeTitleEn": Exciting English episode title
- "coverHookMy": Short 3-5 word high-impact Myanmar text for the auto-generated video cover/thumbnail
- "coverHookEn": Short 3-5 word high-impact English text for the auto-generated video cover/thumbnail
- "visualKey": one of "noir", "pagoda", "alley", "scifi"
- "subtitles": 3 copyright-safe transformative Fair-Use bilingual (Myanmar Unicode + English) subtitle cues for this episode (0-4s, 4-8s, 8-12s), where cue 1 ALWAYS begins with the episode number announcement (e.g. "အပိုင်း (၁) — ..." and "Part 1 — ...").`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            episodes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  partNumber: { type: Type.INTEGER },
                  partLabelMy: { type: Type.STRING },
                  partLabelEn: { type: Type.STRING },
                  episodeTitleMy: { type: Type.STRING },
                  episodeTitleEn: { type: Type.STRING },
                  coverHookMy: { type: Type.STRING },
                  coverHookEn: { type: Type.STRING },
                  visualKey: {
                    type: Type.STRING,
                    description: 'Must be one of: noir, pagoda, alley, scifi',
                  },
                  subtitles: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        startSec: { type: Type.NUMBER },
                        endSec: { type: Type.NUMBER },
                        speaker: { type: Type.STRING },
                        textMy: { type: Type.STRING },
                        textEn: { type: Type.STRING },
                      },
                      required: ['id', 'startSec', 'endSec', 'speaker', 'textMy', 'textEn'],
                    },
                  },
                },
                required: [
                  'partNumber',
                  'partLabelMy',
                  'partLabelEn',
                  'episodeTitleMy',
                  'episodeTitleEn',
                  'coverHookMy',
                  'coverHookEn',
                  'visualKey',
                  'subtitles',
                ],
              },
            },
          },
          required: ['episodes'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('AI Auto-Split Episodes Error:', msg);
    return res.status(500).json({ error: msg });
  }
});

async function startServer() {
  const PORT = 3000;
  const httpServer = createHttpServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr:
          process.env.DISABLE_HMR === 'true'
            ? false
            : {
                server: httpServer,
              },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`CineCut Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
