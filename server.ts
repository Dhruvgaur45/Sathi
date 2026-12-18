import 'dotenv/config';
import express from 'express';
import type {Request, Response} from 'express';
import path from 'path';
import {fileURLToPath} from 'url';
import {
  answerNavigationHelpServer,
  explainResultServer,
  extractCheckSignsServer,
  extractDangerSignsServer,
  generateCareGuideServer,
  greetAndRouteServer,
  interpretVagueAnswerServer,
  rewriteRemainingQuestionsServer,
} from './server/geminiService.ts';
import type {PatientGroup} from './src/lib/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(express.json({limit: '1mb'}));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ok: true});
  });

  app.post('/api/triage/extract', async (req: Request, res: Response) => {
    const {text, patientGroup, language} = req.body as {
      text?: string;
      patientGroup?: string;
      language?: 'hi' | 'en';
    };

    if (!text || !text.trim()) {
      res.status(400).json({error: 'Text input is required.'});
      return;
    }

    try {
      const data = await extractDangerSignsServer({
        text: text.trim(),
        patientGroup,
        language,
      });
      res.json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gemini request failed';
      const status = message === 'API_KEY_MISSING' ? 503 : 502;
      res.status(status).json({
        error: message,
        code: message === 'API_KEY_MISSING' ? 'API_KEY_MISSING' : 'UPSTREAM_GEMINI_ERROR',
      });
    }
  });

  app.post('/api/triage/explain', async (req: Request, res: Response) => {
    const body = req.body as {
      level?: 'RED' | 'AMBER' | 'GREEN';
      reasonHi?: string;
      reasonEn?: string;
      workerHi?: string;
      workerEn?: string;
      actionHi?: string;
      actionEn?: string;
      patientGroup?: string;
      language?: 'hi' | 'en';
      escalatedDueToUncertainty?: boolean;
    };

    try {
      const data = await explainResultServer(body);
      res.json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gemini explain failed';
      const status = message === 'API_KEY_MISSING' ? 503 : 502;
      res.status(status).json({
        error: message,
        code: message === 'API_KEY_MISSING' ? 'API_KEY_MISSING' : 'UPSTREAM_GEMINI_ERROR',
      });
    }
  });

  app.post('/api/ai/guide', async (req: Request, res: Response) => {
    const {topic, context, language, fallbackText} = req.body as {
      topic?: string;
      context?: string;
      language?: 'hi' | 'en';
      fallbackText?: string;
    };

    if (!topic || !fallbackText) {
      res.status(400).json({error: 'Topic and fallbackText are required.'});
      return;
    }

    try {
      const data = await generateCareGuideServer({
        topic,
        context: context ?? '',
        language,
        fallbackText,
      });
      res.json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gemini guide failed';
      const status = message === 'API_KEY_MISSING' ? 503 : 502;
      res.status(status).json({
        error: message,
        code: message === 'API_KEY_MISSING' ? 'API_KEY_MISSING' : 'UPSTREAM_GEMINI_ERROR',
      });
    }
  });

  app.post('/api/ai/greet', async (req: Request, res: Response) => {
    const {text, uiLanguage} = req.body as {
      text?: string;
      uiLanguage?: 'hi' | 'en';
    };

    if (!text || !text.trim()) {
      res.status(400).json({error: 'Greeting text is required.'});
      return;
    }

    try {
      const data = await greetAndRouteServer({
        text: text.trim(),
        uiLanguage,
      });
      res.json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gemini greet failed';
      const status = message === 'API_KEY_MISSING' ? 503 : 502;
      res.status(status).json({
        error: message,
        code: message === 'API_KEY_MISSING' ? 'API_KEY_MISSING' : 'UPSTREAM_GEMINI_ERROR',
      });
    }
  });

  app.post('/api/ai/help', async (req: Request, res: Response) => {
    const {question, language} = req.body as {
      question?: string;
      language?: 'hi' | 'en';
    };

    if (!question || !question.trim()) {
      res.status(400).json({error: 'Question is required.'});
      return;
    }

    try {
      const data = await answerNavigationHelpServer({
        question: question.trim(),
        language,
      });
      res.json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gemini help failed';
      const status = message === 'API_KEY_MISSING' ? 503 : 502;
      res.status(status).json({
        error: message,
        code: message === 'API_KEY_MISSING' ? 'API_KEY_MISSING' : 'UPSTREAM_GEMINI_ERROR',
      });
    }
  });

  app.post('/api/triage/extract-signs', async (req: Request, res: Response) => {
    const {text, patientGroup, language} = req.body as {
      text?: string;
      patientGroup?: PatientGroup;
      language?: 'hi' | 'en';
    };

    if (!text || !text.trim()) {
      res.status(400).json({error: 'Text is required.'});
      return;
    }

    try {
      const data = await extractCheckSignsServer({
        text: text.trim(),
        patientGroup,
        language,
      });
      res.json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gemini extract-signs failed';
      const status = message === 'API_KEY_MISSING' ? 503 : 502;
      res.status(status).json({
        error: message,
        code: message === 'API_KEY_MISSING' ? 'API_KEY_MISSING' : 'UPSTREAM_GEMINI_ERROR',
      });
    }
  });

  app.post('/api/triage/rewrite-questions', async (req: Request, res: Response) => {
    const {questions, patientGroup, language} = req.body as {
      questions?: Array<{id: string; defaultHi: string; defaultEn: string}>;
      patientGroup?: PatientGroup;
      language?: 'hi' | 'en';
    };

    if (!Array.isArray(questions) || questions.length === 0) {
      res.status(400).json({error: 'Questions array is required.'});
      return;
    }

    try {
      const data = await rewriteRemainingQuestionsServer({
        questions,
        patientGroup: patientGroup ?? 'adult',
        language,
      });
      res.json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gemini rewrite failed';
      const status = message === 'API_KEY_MISSING' ? 503 : 502;
      res.status(status).json({
        error: message,
        code: message === 'API_KEY_MISSING' ? 'API_KEY_MISSING' : 'UPSTREAM_GEMINI_ERROR',
      });
    }
  });

  app.post('/api/triage/interpret-answer', async (req: Request, res: Response) => {
    const {answerText, questionText, language} = req.body as {
      answerText?: string;
      questionText?: string;
      language?: 'hi' | 'en';
    };

    if (!answerText || !answerText.trim()) {
      res.status(400).json({error: 'Answer text is required.'});
      return;
    }

    try {
      const data = await interpretVagueAnswerServer({
        answerText: answerText.trim(),
        questionText: questionText ?? '',
        language,
      });
      res.json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gemini interpret failed';
      const status = message === 'API_KEY_MISSING' ? 503 : 502;
      res.status(status).json({
        error: message,
        code: message === 'API_KEY_MISSING' ? 'API_KEY_MISSING' : 'UPSTREAM_GEMINI_ERROR',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });

    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const safeCode = result.code.replace(
          /const createWebSocketModuleRunnerTransport = \(options\) => \{[\s\S]*?ws\.send\(JSON\.stringify\(data\)\);\s*\}\s*\};\s*\};/,
          'const createWebSocketModuleRunnerTransport = () => ({ async connect() {}, disconnect() {}, send() {} });',
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.send(safeCode);
      } catch {
        next();
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const portArgIndex = process.argv.indexOf('--port');
  const cliPort =
    portArgIndex !== -1 && process.argv[portArgIndex + 1]
      ? Number(process.argv[portArgIndex + 1])
      : NaN;
  const port = Number.isFinite(cliPort)
    ? cliPort
    : Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Saathi server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
