import { Type } from '@google/genai';
import { createGeminiClient } from './geminiClient';

export interface GeneratedTopicResult {
  title: string;
  subtitle: string;
  svgDataUrl: string;
}

const SCENE_THEMES = [
  '銭湯の番台に座る中世ヨーロッパの甲冑騎士と困惑する常連客',
  '回転寿司のレーンに堂々と乗って回ってくる正装のフラミンゴ',
  '学校の屋上で真剣に将棋を指す二足歩行のカピバラと宇宙飛行士',
  '商店街の福引きコーナーで一等の鐘を全力で鳴らすゴリラ店員',
  '深夜のファミレスでパフェを前に人生相談している大仏とサラリーマン',
  '満開の桜の下でプロ顔負けのターンテーブルを回す柴犬DJ',
  '交番で道案内をしている江戸時代の忍者とスマホを持つ観光客',
  'オフィスビルのエレベーターにぎゅうぎゅう詰めのペンギン新入社員たち',
];

function sanitizeSvg(svg: string): string {
  let clean = svg.trim();
  // Extract <svg ...>...</svg> if wrapped in extra text
  const match = clean.match(/<svg[\s\S]*<\/svg>/i);
  if (match) {
    clean = match[0];
  }
  // Remove script tags, foreignObject, and inline event handlers
  clean = clean.replace(/<script[\s\S]*?<\/script>/gi, '');
  clean = clean.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '');
  clean = clean.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  clean = clean.replace(/javascript:/gi, '');

  if (!clean.toLowerCase().startsWith('<svg')) {
    throw new Error('AIが有効なSVGお題シーンを生成できませんでした。もう一度お試しください。');
  }

  // Ensure explicit xmlns and 16:9 viewBox
  if (!clean.includes('xmlns=')) {
    clean = clean.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!clean.includes('viewBox=')) {
    clean = clean.replace('<svg', '<svg viewBox="0 0 1280 720"');
  }
  return clean;
}

export async function generateAiComedyTopic(): Promise<GeneratedTopicResult> {
  const ai = createGeminiClient();
  const seedHint = SCENE_THEMES[Math.floor(Math.random() * SCENE_THEMES.length)];

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      `日本のテレビ大喜利バトル番組『BOKERU ARENA』で使う、見た瞬間に思わずボケたくなる「シュールなお題ビジュアル（16:9 SVGイラスト）」と「写真で一言のお題タイトル」を1セット生成してください。`,
      `インスピレーションの方向性（そのままでも、さらにひねった完全オリジナルでもOK）：${seedHint}`,
      `要件:`,
      `1. title: 25文字以内のキレのある日本語お題（例：「この状況、何の会議？」）`,
      `2. subtitle: 10文字以内の短いラベル（例：「AI生成お題」）`,
      `3. svgMarkup: viewBox="0 0 1280 720" width="1280" height="720" の完全な <svg> タグ。背景グラデーション、照明、キャラクター、小道具を25個以上の図形（rect, circle, ellipse, path, polygon, linearGradient）で色鮮やかで表情豊かに描写すること。絵の中に文字(<text>)は極力入れず、視覚的な面白さ・シュールさで見せること。外部URLやscriptは禁止。`,
    ].join('\n'),
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: '大喜利のお題タイトル（日本語）' },
          subtitle: { type: Type.STRING, description: '短いサブタイトル' },
          svgMarkup: { type: Type.STRING, description: '1280x720の完全なSVGイラストコード' },
        },
        required: ['title', 'subtitle', 'svgMarkup'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Geminiからの応答が空でした。');
  }

  const parsed = JSON.parse(rawText) as {
    title?: string;
    subtitle?: string;
    svgMarkup?: string;
  };

  if (!parsed.title || !parsed.svgMarkup) {
    throw new Error('お題データの形式が不正でした。');
  }

  const safeSvg = sanitizeSvg(parsed.svgMarkup);
  const svgBase64 = Buffer.from(safeSvg, 'utf-8').toString('base64');

  return {
    title: parsed.title.trim(),
    subtitle: (parsed.subtitle || 'AI生成お題').trim(),
    svgDataUrl: `data:image/svg+xml;base64,${svgBase64}`,
  };
}
