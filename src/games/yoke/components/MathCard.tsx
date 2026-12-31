import { Problem } from '../logic/math';

// 筆算の形で見せる。1 けたどうしは横の式、かぞえる問題は絵
function Sum({ op, a, b, emoji }: Problem) {
  if (op === 'count') return <div className="yoke-sum-count">{emoji.repeat(a)}</div>;
  if (op === '÷') {
    return (
      <div className="yoke-sum yoke-sum-div">
        <span className="yoke-sum-answer">？</span>
        <span>{b}</span>
        <span className="yoke-sum-inside">{a}</span>
      </div>
    );
  }
  const sign = op === '-' ? '−' : op === '+' ? '＋' : '×';
  if (a < 10 && b < 10) return <div className="yoke-sum">{a} {sign} {b} ＝ ？</div>;
  return (
    <div className="yoke-sum yoke-sum-tate">
      <span />
      <span>{a}</span>
      <span>{sign}</span>
      <span>{b}</span>
      <span className="yoke-sum-answer yoke-sum-line">？</span>
    </div>
  );
}

const SPOKEN = { '+': 'たす', '-': 'ひく', '×': 'かける', '÷': 'わる' };

export function MathCard({ problem }: { problem: Problem }) {
  const { op, a, b } = problem;
  return (
    <>
      <h2>{op === 'count' ? 'いくつ あるかな？' : 'けいさん しよう！'}</h2>
      <div role="img" aria-label={op === 'count' ? `${problem.emoji}を かぞえる` : `${a} ${SPOKEN[op]} ${b}`}>
        <Sum {...problem} />
      </div>
      <p>こたえの すうじを とってね。<br />とれたら ⭐ 1こ！</p>
    </>
  );
}
