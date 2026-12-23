import { randomUUID } from 'node:crypto';
import quizzesData from '../data/quizzes.json';
import { GeoError, NotFoundError, ValidationError } from '../errors';
import { Level, LEVELS } from '../types';
import { tryParseLevel } from '../validation';
import trailServiceDefault, { TrailService } from './trailService';

const OPTION_KEYS = ['A', 'B', 'C', 'D', 'E'] as const;

/** Formato do arquivo `quizzes.json`. */
export interface RawQuizQuestion {
  id: string;
  tech: string;
  moduleId: string;
  question: string;
  /** 2 a 5 alternativas; a letra de cada uma (A, B, C...) é a sua posição. */
  options: string[];
  /** Letra da alternativa correta. */
  answer: string;
  explanation: string;
}

export interface QuizQuestion extends RawQuizQuestion {
  level: Level;
  /** XP concedido na PRIMEIRA vez que a pessoa acerta esta questão. */
  xp: number;
}

/** Questão como é entregue a quem estuda: nunca contém a resposta nem a explicação. */
export interface PublicQuizQuestion {
  id: string;
  moduleId: string;
  level: Level;
  question: string;
  options: Array<{ key: string; text: string }>;
}

export interface QuizAnswer {
  questionId: string;
  choice: string;
}

export interface QuizQuestionResult {
  questionId: string;
  moduleId: string;
  correct: boolean;
  yourAnswer: string;
  correctAnswer: string;
  explanation: string;
  /** XP que esta questão vale (o ProgressService só concede na primeira vez que ela é acertada). */
  xp: number;
}

export interface QuizEvaluation {
  total: number;
  correct: number;
  /** 0-100. */
  score: number;
  passed: boolean;
  passScore: number;
  results: QuizQuestionResult[];
}

export interface GenerateQuizOptions {
  tech?: string;
  level?: string;
  moduleId?: string;
  count?: number;
  /** Questões já acertadas, evitadas enquanto houver alternativa. */
  excludeIds?: string[];
}

export interface GeneratedQuiz {
  /** Identificador de uso único, exigido na correção. */
  quizId: string;
  tech: string;
  level?: Level;
  moduleId?: string;
  total: number;
  /** true quando faltaram questões inéditas e algumas já acertadas foram repetidas. */
  includesRepeats: boolean;
  questions: PublicQuizQuestion[];
}

export interface QuizServiceOptions {
  questions?: RawQuizQuestion[];
  trails?: TrailService;
  rng?: () => number;
  passScore?: number;
}

export const QUIZ_XP_BY_LEVEL: Record<Level, number> = { iniciante: 5, intermediario: 10, avancado: 20 };
export const QUIZ_DEFAULT_COUNT = 5;
export const QUIZ_MAX_COUNT = 10;
/** Quizzes com menos questões que isso não contam para conquistas (evita "farm" com quizzes de 1 questão). */
export const QUIZ_MIN_COUNTED = 3;
export const QUIZ_MAX_ANSWERS = 20;
/** Validade de um quiz gerado e ainda não respondido. */
export const QUIZ_TTL_MS = 60 * 60 * 1000;
const MAX_OPEN_QUIZZES = 1000;

export class QuizService {
  private readonly questions: QuizQuestion[];
  private readonly byId = new Map<string, QuizQuestion>();
  private readonly trails: TrailService;
  private readonly rng: () => number;
  private readonly passScore: number;
  private readonly open = new Map<string, { questionIds: string[]; expiresAt: number }>();

  constructor(options: QuizServiceOptions = {}) {
    this.trails = options.trails ?? trailServiceDefault;
    this.rng = options.rng ?? Math.random;
    this.passScore = options.passScore ?? 70;
    const raw = options.questions ?? (quizzesData as unknown as RawQuizQuestion[]);

    this.questions = raw.map((q) => {
      const fail = (m: string): never => {
        throw new GeoError('INTERNAL', `Questão de quiz inválida "${q.id}": ${m}`);
      };
      if (this.byId.has(q.id)) fail('id duplicado');
      if (!this.trails.tryResolveTech(q.tech)) fail(`tecnologia desconhecida "${q.tech}"`);
      const mod = this.trails.getModule(q.moduleId);
      if (mod.tech !== q.tech) fail(`módulo "${q.moduleId}" pertence a outra trilha`);
      if (q.options.length < 2 || q.options.length > OPTION_KEYS.length) fail('deve ter de 2 a 5 alternativas');
      if (new Set(q.options.map((o) => o.trim())).size !== q.options.length) fail('alternativas repetidas');
      if (!OPTION_KEYS.slice(0, q.options.length).includes(q.answer as (typeof OPTION_KEYS)[number])) {
        fail(`resposta "${q.answer}" fora das alternativas`);
      }
      if (!q.question.trim() || !q.explanation.trim()) fail('enunciado e explicação são obrigatórios');
      const question: QuizQuestion = { ...q, level: mod.level, xp: QUIZ_XP_BY_LEVEL[mod.level] };
      this.byId.set(q.id, question);
      return question;
    });
  }

  getQuestion(id: string): QuizQuestion {
    const found = this.byId.get(id.trim());
    if (!found) throw new NotFoundError(`Questão não encontrada: ${id}`);
    return { ...found };
  }

  listQuestions(filter: { tech?: string; level?: string; moduleId?: string } = {}): QuizQuestion[] {
    const tech = filter.tech ? this.trails.resolveTech(filter.tech) : undefined;
    const level = filter.level ? tryParseLevel(filter.level) : undefined;
    return this.questions
      .filter(
        (q) => (!tech || q.tech === tech) && (!level || q.level === level) && (!filter.moduleId || q.moduleId === filter.moduleId)
      )
      .map((q) => ({ ...q }));
  }

  /** Quantidade de questões por trilha (para painéis de progresso). */
  countByTech(tech: string): number {
    return this.questions.filter((q) => q.tech === tech).length;
  }

  /** Sorteia questões (sem a resposta) por trilha, nível ou módulo, priorizando as ainda não acertadas. */
  generate(options: GenerateQuizOptions): GeneratedQuiz {
    const count = options.count ?? QUIZ_DEFAULT_COUNT;
    if (!Number.isInteger(count) || count < 1 || count > QUIZ_MAX_COUNT) {
      throw new ValidationError(`"count" deve ser um inteiro entre 1 e ${QUIZ_MAX_COUNT}`);
    }

    let tech: string | undefined;
    let level: Level | undefined;
    let moduleId: string | undefined;
    if (options.moduleId) {
      const mod = this.trails.resolveModule(options.moduleId, options.tech);
      moduleId = mod.id;
      tech = mod.tech;
      level = mod.level;
    } else {
      if (!options.tech) throw new ValidationError('Informe "tech" ou "moduleId" para gerar um quiz');
      tech = this.trails.resolveTech(options.tech);
      if (options.level) {
        level = tryParseLevel(options.level);
        if (!level) throw new ValidationError(`Nível inválido: "${options.level}". Use: ${LEVELS.join(', ')}`);
      }
    }

    const pool = this.questions.filter(
      (q) => q.tech === tech && (!moduleId || q.moduleId === moduleId) && (!level || q.level === level)
    );
    if (pool.length === 0) {
      throw new NotFoundError(`Nenhuma questão disponível para ${moduleId ?? tech}${level ? ` (${level})` : ''}`);
    }

    const exclude = new Set(options.excludeIds ?? []);
    const fresh = this.shuffle(pool.filter((q) => !exclude.has(q.id)));
    const repeats = this.shuffle(pool.filter((q) => exclude.has(q.id)));
    const picked = [...fresh, ...repeats].slice(0, count);

    const quizId = randomUUID();
    if (this.open.size >= MAX_OPEN_QUIZZES) this.open.delete(this.open.keys().next().value as string);
    this.open.set(quizId, { questionIds: picked.map((q) => q.id), expiresAt: Date.now() + QUIZ_TTL_MS });

    return {
      quizId,
      tech,
      level,
      moduleId,
      total: picked.length,
      includesRepeats: picked.some((q) => exclude.has(q.id)),
      questions: picked.map((q) => this.toPublic(q)),
    };
  }

  /** Corrige um quiz gerado por `generate`: exige todas as questões dele e só aceita um envio. */
  submit(quizId: string, answers: QuizAnswer[]): QuizEvaluation {
    const quiz = this.open.get(quizId);
    if (!quiz || quiz.expiresAt < Date.now()) {
      this.open.delete(quizId);
      throw new NotFoundError('Quiz inexistente, expirado ou já respondido. Gere um novo com generate_quiz.');
    }
    const sent = new Set(answers.map((a) => a.questionId.trim()));
    if (answers.length !== quiz.questionIds.length || !quiz.questionIds.every((id) => sent.has(id))) {
      throw new ValidationError('Responda exatamente as questões do quiz gerado');
    }
    const evaluation = this.evaluate(answers); // se lançar, o quiz continua aberto para correção
    this.open.delete(quizId);
    return evaluation;
  }

  /** Corrige as respostas. Cada `choice` é a letra da alternativa (A, B, C...), sem diferenciar maiúsculas. */
  evaluate(answers: QuizAnswer[]): QuizEvaluation {
    if (answers.length === 0) throw new ValidationError('Envie ao menos uma resposta');
    if (answers.length > QUIZ_MAX_ANSWERS) {
      throw new ValidationError(`No máximo ${QUIZ_MAX_ANSWERS} respostas por envio`);
    }
    const seen = new Set<string>();
    const results = answers.map((a): QuizQuestionResult => {
      const question = this.getQuestion(a.questionId);
      if (seen.has(question.id)) throw new ValidationError(`Questão repetida no envio: ${question.id}`);
      seen.add(question.id);

      const choice = a.choice.trim().toUpperCase();
      const valid = OPTION_KEYS.slice(0, question.options.length) as readonly string[];
      if (!valid.includes(choice)) {
        throw new ValidationError(`Alternativa inválida "${a.choice}" na questão ${question.id}. Use: ${valid.join(', ')}`);
      }
      return {
        questionId: question.id,
        moduleId: question.moduleId,
        correct: choice === question.answer,
        yourAnswer: choice,
        correctAnswer: question.answer,
        explanation: question.explanation,
        xp: question.xp,
      };
    });

    const correct = results.filter((r) => r.correct).length;
    const score = Math.round((correct / results.length) * 100);
    return { total: results.length, correct, score, passed: score >= this.passScore, passScore: this.passScore, results };
  }

  private toPublic(q: QuizQuestion): PublicQuizQuestion {
    return {
      id: q.id,
      moduleId: q.moduleId,
      level: q.level,
      question: q.question,
      options: q.options.map((text, i) => ({ key: OPTION_KEYS[i], text })),
    };
  }

  private shuffle<T>(items: T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
}

export default new QuizService();
