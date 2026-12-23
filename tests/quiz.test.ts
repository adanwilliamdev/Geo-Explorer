import { QuizService, RawQuizQuestion } from '../src/services/quizService';
import { TrailService } from '../src/services/trailService';
import { makeServices } from './helpers';

const trails = new TrailService();

const q = (over: Partial<RawQuizQuestion> = {}): RawQuizQuestion => ({
  id: 'java-t1',
  tech: 'java',
  moduleId: 'java-poo',
  question: 'Pergunta?',
  options: ['um', 'dois', 'três'],
  answer: 'B',
  explanation: 'Porque sim.',
  ...over,
});

describe('banco de quizzes (dados reais)', () => {
  const service = new QuizService({ trails });

  test('todo módulo do catálogo tem ao menos uma questão', () => {
    for (const tech of trails.listTechnologies()) {
      for (const mod of trails.getModules(tech)) {
        expect(service.listQuestions({ moduleId: mod.id }).length).toBeGreaterThan(0);
      }
    }
  });

  test('o gabarito é distribuído entre as alternativas (sem viés de posição)', () => {
    const counts: Record<string, number> = {};
    for (const item of service.listQuestions()) counts[item.answer] = (counts[item.answer] ?? 0) + 1;
    expect(Object.keys(counts).length).toBeGreaterThanOrEqual(4);
    for (const n of Object.values(counts)) expect(n).toBeLessThan(service.listQuestions().length * 0.45);
  });
});

describe('QuizService', () => {
  test('valida o banco na inicialização', () => {
    const bad = (over: Partial<RawQuizQuestion>) => () => new QuizService({ trails, questions: [q(over)] });
    expect(bad({ tech: 'cobol' })).toThrow('tecnologia desconhecida');
    expect(bad({ moduleId: 'node-express' })).toThrow('outra trilha');
    expect(bad({ moduleId: 'java-inexistente' })).toThrow('Módulo não encontrado');
    expect(bad({ options: ['só uma'] })).toThrow('2 a 5');
    expect(bad({ options: ['a', 'a'] , answer: 'A'})).toThrow('repetidas');
    expect(bad({ answer: 'D' })).toThrow('fora das alternativas');
    expect(bad({ explanation: ' ' })).toThrow('obrigatórios');
    expect(() => new QuizService({ trails, questions: [q(), q()] })).toThrow('duplicado');
  });

  test('generate nunca expõe gabarito nem explicação', () => {
    const service = new QuizService({ trails, rng: () => 0 });
    const quiz = service.generate({ tech: 'java', count: 5 });
    expect(quiz.total).toBe(5);
    const text = JSON.stringify(quiz);
    expect(text).not.toContain('explanation');
    expect(text).not.toContain('"answer"');
    expect(quiz.questions[0].options[0].key).toBe('A');
  });

  test('generate por módulo, por nível e com excludeIds', () => {
    const service = new QuizService({ trails, rng: () => 0 });
    const byModule = service.generate({ moduleId: 'sql-joins' });
    expect(byModule.tech).toBe('sql');
    expect(byModule.level).toBe('intermediario');
    expect(byModule.questions.every((x) => x.moduleId === 'sql-joins')).toBe(true);

    const byLevel = service.generate({ tech: 'go', level: 'avancado', count: 10 });
    expect(byLevel.questions.every((x) => x.level === 'avancado')).toBe(true);

    const all = service.listQuestions({ moduleId: 'sql-joins' }).map((x) => x.id);
    const fresh = service.generate({ moduleId: 'sql-joins', count: 1, excludeIds: [all[0]] });
    expect(fresh.questions[0].id).not.toBe(all[0]);
    expect(fresh.includesRepeats).toBe(false);
    const repeated = service.generate({ moduleId: 'sql-joins', count: 2, excludeIds: all });
    expect(repeated.includesRepeats).toBe(true);
  });

  test('generate valida parâmetros', () => {
    const service = new QuizService({ trails });
    expect(() => service.generate({})).toThrow('tech');
    expect(() => service.generate({ tech: 'java', count: 0 })).toThrow('count');
    expect(() => service.generate({ tech: 'java', count: 11 })).toThrow('count');
    expect(() => service.generate({ tech: 'java', level: 'mestre' })).toThrow('Nível inválido');
    expect(() => service.generate({ tech: 'cobol' })).toThrow('Trilha não encontrada');
  });

  test('evaluate corrige no servidor, aceita minúsculas e informa o gabarito', () => {
    const service = new QuizService({ trails, questions: [q({ id: 'java-a' }), q({ id: 'java-b', answer: 'C' })], passScore: 70 });
    const ev = service.evaluate([
      { questionId: 'java-a', choice: ' b ' },
      { questionId: 'java-b', choice: 'A' },
    ]);
    expect(ev.correct).toBe(1);
    expect(ev.score).toBe(50);
    expect(ev.passed).toBe(false);
    expect(ev.results[0]).toMatchObject({ correct: true, yourAnswer: 'B', correctAnswer: 'B', xp: 10 });
    expect(ev.results[1]).toMatchObject({ correct: false, correctAnswer: 'C', explanation: 'Porque sim.' });
  });

  test('evaluate rejeita envios inválidos', () => {
    const service = new QuizService({ trails, questions: [q()] });
    expect(() => service.evaluate([])).toThrow('ao menos uma');
    expect(() => service.evaluate([{ questionId: 'nao-existe', choice: 'A' }])).toThrow('Questão não encontrada');
    expect(() => service.evaluate([{ questionId: 'java-t1', choice: 'D' }])).toThrow('Alternativa inválida');
    expect(() =>
      service.evaluate([
        { questionId: 'java-t1', choice: 'A' },
        { questionId: 'java-t1', choice: 'B' },
      ])
    ).toThrow('repetida');
    expect(() => service.evaluate(Array.from({ length: 21 }, () => ({ questionId: 'java-t1', choice: 'A' })))).toThrow('No máximo');
  });

  test('XP por questão depende do nível do módulo', () => {
    const service = new QuizService({ trails });
    expect(service.getQuestion('java-q01').xp).toBe(5);
    expect(service.listQuestions({ level: 'intermediario' })[0].xp).toBe(10);
    expect(service.listQuestions({ level: 'avancado' })[0].xp).toBe(20);
  });
});

describe('quizzes no ProgressService', () => {
  const allCorrect = (s: ReturnType<typeof makeServices>, ids: string[]) =>
    ids.map((id) => ({ questionId: id, choice: s.quizzes.getQuestion(id).answer }));

  test('XP só na primeira vez que a questão é acertada (sem farm)', () => {
    const s = makeServices();
    const ids = s.quizzes.generate({ tech: 'java', level: 'iniciante', count: 3 }).questions.map((x) => x.id);
    const first = s.progress.recordQuizResult('Ana Costa', s.quizzes.evaluate(allCorrect(s, ids)));
    expect(first.newlyMastered).toEqual(ids);
    expect(first.xpEarned).toBe(ids.length * 5);
    expect(first.user.xp).toBe(ids.length * 5);

    const again = s.progress.recordQuizResult('Ana Costa', s.quizzes.evaluate(allCorrect(s, ids)));
    expect(again.xpEarned).toBe(0);
    expect(again.newlyMastered).toEqual([]);
    expect(again.user.xp).toBe(first.user.xp);
    expect(s.progress.masteredQuestionIds('Ana Costa').sort()).toEqual([...ids].sort());
  });

  test('quem erra não ganha XP ao reenviar com o gabarito', () => {
    const s = makeServices();
    const ids = ['java-q01', 'java-q02', 'java-q03'];
    const wrong = ids.map((id) => {
      const answer = s.quizzes.getQuestion(id).answer;
      return { questionId: id, choice: answer === 'A' ? 'B' : 'A' };
    });
    const r1 = s.progress.recordQuizResult('Ana Costa', s.quizzes.evaluate(wrong));
    expect(r1.xpEarned).toBe(0);
    expect(r1.evaluation.passed).toBe(false);
    const r2 = s.progress.recordQuizResult('Ana Costa', s.quizzes.evaluate(allCorrect(s, ids)));
    expect(r2.xpEarned).toBe(0);
  });

  test('conquistas: Mente Afiada (100%) e Mestre dos Quizzes (5 aprovações)', () => {
    const s = makeServices();
    const ids = ['go-q01', 'go-q02', 'go-q03'];
    const r = s.progress.recordQuizResult('Ana Costa', s.quizzes.evaluate(allCorrect(s, ids)));
    expect(r.newAchievements.map((a) => a.id)).toContain('quiz-ace');
    expect(r.user.quizzesPassed).toBe(1);

    let last = r;
    for (let i = 0; i < 4; i++) last = s.progress.recordQuizResult('Ana Costa', s.quizzes.evaluate(allCorrect(s, ids)));
    expect(last.user.achievements.map((a) => a.id)).toContain('quiz-master');
    expect(last.user.quizzesPassed).toBe(5);
  });

  test('quizzes com menos de 3 questões não contam para aprovação nem conquistas', () => {
    const s = makeServices();
    for (let i = 0; i < 6; i++) {
      const r = s.progress.recordQuizResult('Ana Costa', s.quizzes.evaluate(allCorrect(s, ['sql-q01'])));
      expect(r.counted).toBe(false);
    }
    const summary = s.progress.getProgress('Ana Costa').user;
    expect(summary.quizzesPassed).toBe(0);
    expect(summary.achievements.map((a) => a.id)).not.toContain('quiz-ace');
    expect(summary.xp).toBe(5);
  });

  test('o painel mostra o domínio das questões por trilha e matricula automaticamente', () => {
    const s = makeServices();
    s.progress.recordQuizResult('Ana Costa', s.quizzes.evaluate(allCorrect(s, ['sql-q01', 'sql-q02', 'sql-q03'])));
    const p = s.progress.getProgress('Ana Costa');
    expect(p.user.enrolledIn).toContain('sql');
    expect(p.trails[0].quiz.mastered).toBe(3);
    expect(p.trails[0].quiz.total).toBe(s.quizzes.countByTech('sql'));
  });

  test('registros antigos (sem o campo quiz) continuam funcionando', () => {
    const s = makeServices();
    s.progress.enroll('Ana Costa', 'java');
    expect(s.progress.masteredQuestionIds('Ana Costa')).toEqual([]);
    expect(s.progress.getProgress('Ana Costa').user.questionsMastered).toBe(0);
    expect(s.progress.masteredQuestionIds('Pessoa Nova')).toEqual([]);
  });

  test('generate_quiz prioriza questões ainda não acertadas', () => {
    const s = makeServices();
    const ids = s.quizzes.listQuestions({ moduleId: 'java-poo' }).map((x) => x.id);
    s.progress.recordQuizResult('Ana Costa', s.quizzes.evaluate(allCorrect(s, [ids[0]])));
    const next = s.quizzes.generate({ moduleId: 'java-poo', count: 1, excludeIds: s.progress.masteredQuestionIds('Ana Costa') });
    expect(next.questions[0].id).toBe(ids[1]);
  });
});

describe('sessão de quiz', () => {
  test('exige o conjunto completo e aceita um único envio', () => {
    const { quizzes } = makeServices();
    const quiz = quizzes.generate({ tech: 'java', count: 3 });
    const answers = quiz.questions.map((q) => ({ questionId: q.id, choice: 'A' }));
    expect(() => quizzes.submit(quiz.quizId, answers.slice(1))).toThrow('exatamente');
    expect(quizzes.submit(quiz.quizId, answers).total).toBe(3);
    expect(() => quizzes.submit(quiz.quizId, answers)).toThrow('já respondido');
  });
});
