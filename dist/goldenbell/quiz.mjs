export const QUIZ_TYPES = {ox:'OX', choice:'4지선다', text:'주관식'};
export const OX_CHOICES = Object.freeze(['O', 'X']);
export const isObjective = type => type === 'ox' || type === 'choice';

export function validateQuestion(input) {
  const {t = 'text'} = input;
  const q = String(input.q ?? '').trim();
  const a = String(input.a ?? '').trim();
  const e = String(input.e ?? '').trim();
  if (!Object.hasOwn(QUIZ_TYPES, t) || !q || q.length > 500 || !a || a.length > 500 || e.length > 1000) {
    throw new Error('문제(500자 이내), 정답(500자 이내), 해설(1,000자 이내)을 확인하세요.');
  }
  const choices = t === 'ox' ? OX_CHOICES : t === 'choice' && Array.isArray(input.choices)
    ? input.choices.map(choice => String(choice).trim()) : [];
  if (t === 'ox' && !OX_CHOICES.includes(a)) throw new Error('OX 정답에는 O 또는 X를 입력하세요.');
  if (t === 'choice' && (choices.length !== 4 || choices.some(c => !c || c.length > 160) ||
      new Set(choices).size !== 4 || !/^[1-4]$/.test(a))) {
    throw new Error('서로 다른 보기 4개(각 160자 이내)와 정답 번호 1~4를 입력하세요.');
  }
  return {q, a, e, t, choices, category:String(input.category || '내 문제')};
}

export function gradeChoice(question, submission) {
  return Boolean(isObjective(question?.t) && submission?.f === 1 && submission.t === question.a);
}

export function answerLabel(question, answer = question?.a) {
  if (question?.t === 'choice' && answer) return question.choices[Number(answer) - 1] || answer;
  return answer || '';
}
