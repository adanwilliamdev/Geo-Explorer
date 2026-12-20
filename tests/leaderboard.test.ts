import { completeUpTo, makeServices } from './helpers';

describe('ranking', () => {
  test('ordena por XP, compartilha posição em empates e respeita o limite', () => {
    const s = makeServices();
    s.progress.completeModule('Ana Costa', 'java-sintaxe-basica'); // 60 XP
    s.progress.completeModule('Bruno Lima', 'java-sintaxe-basica'); // 60 XP (empate)
    s.progress.completeModule('Carla Dias', 'java-sintaxe-basica');
    s.progress.completeModule('Carla Dias', 'java-estruturas-controle'); // 110 XP

    const board = s.progress.leaderboard();
    expect(board.scope).toBe('global');
    expect(board.entries.map((e) => [e.position, e.name])).toEqual([
      [1, 'Carla Dias'],
      [2, 'Ana Costa'],
      [2, 'Bruno Lima'],
    ]);
    expect(board.entries[0]).toMatchObject({ xp: 110, modulesCompleted: 2, rankTitle: 'Aprendiz' });
    expect(s.progress.leaderboard({ limit: 1 }).entries.length).toBe(1);
    expect(s.progress.leaderboard({ limit: 1 }).total).toBe(3);
  });

  test('ranking por trilha considera só o XP daquela trilha', () => {
    const s = makeServices();
    completeUpTo(s, 'Ana Costa', 'java', 'iniciante'); // 110 XP em java
    s.progress.completeModule('Bruno Lima', 'sql-fundamentos'); // 60 XP em sql
    s.progress.completeModule('Ana Costa', 'sql-fundamentos');
    s.progress.completeModule('Ana Costa', 'sql-consultas-filtros');

    const sql = s.progress.leaderboard({ tech: 'banco de dados' });
    expect(sql.scope).toBe('sql');
    expect(sql.entries.map((e) => [e.name, e.xp])).toEqual([
      ['Ana Costa', 120],
      ['Bruno Lima', 60],
    ]);
    const js = s.progress.leaderboard({ tech: 'java' });
    expect(js.entries.map((e) => e.name)).toEqual(['Ana Costa']);
    expect(() => s.progress.leaderboard({ tech: 'cobol' })).toThrow('Trilha não encontrada');
  });

  test('quem não tem XP não aparece', () => {
    const s = makeServices();
    s.progress.enroll('Ana Costa', 'java');
    expect(s.progress.leaderboard().entries).toEqual([]);
  });

  test('XP de quiz entra no ranking da trilha', () => {
    const s = makeServices();
    const ids = ['go-q01', 'go-q02', 'go-q03'];
    s.progress.recordQuizResult('Ana Costa', s.quizzes.evaluate(ids.map((id) => ({ questionId: id, choice: s.quizzes.getQuestion(id).answer }))));
    expect(s.progress.leaderboard({ tech: 'go' }).entries[0]).toMatchObject({ name: 'Ana Costa', quizzesPassed: 1 });
    expect(s.progress.leaderboard({ tech: 'java' }).entries).toEqual([]);
  });
});
